import {
  VACCINE_LOCATION_TYPE_LABELS_PT_BR,
  VACCINE_VERIFICATION_LABELS_PT_BR,
  type BabyVaccineRecord,
} from "@babycare/types";
import {
  VACCINE_CLINICAL_DISCLAIMER,
  formatBabyAgePtBr,
  formatDateTimeBR,
  formatIsoDateBR,
  type EvaluatedVaccinationPlan,
} from "@babycare/domain";

export interface VaccinationCardExportInput {
  familyName: string;
  babyName: string;
  babyNickname?: string | null;
  babyBirthDate: string | null;
  timeZone: string;
  plan: EvaluatedVaccinationPlan;
  vaccines: readonly BabyVaccineRecord[];
  generatedAt?: Date;
}

export const VACCINE_PDF_LEGAL_FOOTER =
  "Este documento reproduz os registros do BabyCare e não substitui a carteira oficial de vacinação nem orientação profissional.";

interface PdfTableColumn {
  label: string;
  width: number;
  maxChars: number;
}

const APPLIED_TABLE_COLUMNS: readonly PdfTableColumn[] = [
  { label: "Vacina", width: 170, maxChars: 26 },
  { label: "Dose", width: 82, maxChars: 13 },
  { label: "Data", width: 68, maxChars: 11 },
  { label: "Status", width: 120, maxChars: 19 },
  { label: "Fabricante / Lote", width: 155, maxChars: 24 },
  { label: "Local / Profissional", width: 175, maxChars: 27 },
];

const PENDING_TABLE_COLUMNS: readonly PdfTableColumn[] = [
  { label: "Faixa etária", width: 115, maxChars: 18 },
  { label: "Vacina", width: 245, maxChars: 39 },
  { label: "Dose", width: 115, maxChars: 18 },
  { label: "Data prevista", width: 95, maxChars: 15 },
  { label: "Status", width: 200, maxChars: 32 },
];

/**
 * Converte string Unicode (pt-BR) em sequência escapada de bytes WinAnsi (PDF Type1 Helvetica),
 * preservando acentos latinos (á, é, í, ó, ú, ã, õ, ç, â, ê, ô, à, º, ª, ·, —).
 */
function encodeWinAnsiPdfText(input: string): string {
  const normalized = input.replace(/\r?\n/g, " ");
  let out = "(";
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    let byte = 0x3f; // '?'
    if (code >= 0x20 && code <= 0x7e) {
      byte = code;
    } else if (code >= 0xa0 && code <= 0xff) {
      byte = code;
    } else if (code === 0x2013) {
      byte = 0x96; // en-dash
    } else if (code === 0x2014) {
      byte = 0x97; // em-dash
    } else if (code === 0x2022) {
      byte = 0x95; // bullet
    } else if (code === 0x2018 || code === 0x2019) {
      byte = 0x27; // single quote
    } else if (code === 0x201c || code === 0x201d) {
      byte = 0x22; // double quote
    } else if (code === 0x2026) {
      byte = 0x85; // ellipsis
    }

    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      out += `\\${String.fromCharCode(byte)}`;
    } else if (byte >= 0x20 && byte <= 0x7e) {
      out += String.fromCharCode(byte);
    } else {
      out += `\\${byte.toString(8).padStart(3, "0")}`;
    }
  }
  out += ")";
  return out;
}

/**
 * Quebra texto respeitando largura máxima de coluna e fatiando palavras muito longas
 * (ex.: códigos de lote) para evitar vazamento entre colunas.
 */
function wrapText(text: string, maxChars: number): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const clean = para.replace(/\s+/g, " ").trim();
    if (!clean) continue;
    const words = clean.split(" ");
    let current = "";

    for (const rawWord of words) {
      if (rawWord.length > maxChars) {
        if (current) {
          lines.push(current);
          current = "";
        }
        for (let idx = 0; idx < rawWord.length; idx += maxChars) {
          const slice = rawWord.slice(idx, idx + maxChars);
          if (idx + maxChars < rawWord.length) {
            lines.push(slice);
          } else {
            current = slice;
          }
        }
        continue;
      }

      if (!current) {
        current = rawWord;
      } else if (current.length + 1 + rawWord.length <= maxChars) {
        current += ` ${rawWord}`;
      } else {
        lines.push(current);
        current = rawWord;
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function hasReceiptAttachment(item: BabyVaccineRecord): boolean {
  return Boolean(
    item.receipt_storage_path ||
      (item.attachments && item.attachments.length > 0),
  );
}

/**
 * Gera um PDF 1.4 local e autocontido em A4 PAISAGEM (842 x 595 pt), multipágina,
 * com cabeçalho BabyCare, cards de resumo reais, tabelas com cabeçalho repetido
 * em páginas adicionais, separação estrita entre aplicadas e pendentes, legenda
 * e rodapé informativo — sem envio de dados a terceiros e sem links públicos.
 */
export function buildVaccinationCardPdfBytes(
  input: VaccinationCardExportInput,
): Uint8Array {
  const generatedAt = input.generatedAt ?? new Date();
  const generatedLabel = formatDateTimeBR(
    generatedAt.toISOString(),
    input.timeZone,
  );
  const ageLabel = input.babyBirthDate
    ? formatBabyAgePtBr(input.babyBirthDate, generatedAt, input.timeZone)
    : null;

  const sortedApplied = [...input.vaccines]
    .filter((v) => !v.deleted_at)
    .sort((a, b) => a.administered_on.localeCompare(b.administered_on));

  const withReceiptCount = sortedApplied.filter((v) =>
    hasReceiptAttachment(v),
  ).length;
  const withoutReceiptCount = sortedApplied.length - withReceiptCount;

  const nonAppliedSlots = input.plan.slots.filter(
    (s) => !s.appliedRecord && !s.rule.isConditional,
  );

  // Página A4 PAISAGEM em pontos: 842 x 595
  const pageWidth = 842;
  const pageHeight = 595;
  const marginX = 36;
  const usableWidth = pageWidth - marginX * 2; // 770 pt
  const topY = pageHeight - 36; // 559 pt
  const bottomY = 56; // reserva limpa para o rodapé legal + paginação

  const fullName =
    input.babyNickname && input.babyNickname !== input.babyName
      ? `${input.babyName} (${input.babyNickname})`
      : input.babyName;

  const pages: string[][] = [];
  let currentOps: string[] = [];
  let cursorY = topY;
  let activeTableHeaderRepeat: (() => void) | null = null;

  const drawTableHeader = (
    columns: readonly PdfTableColumn[],
    bgRgb: string,
    textRgb: string,
  ) => {
    const headerH = 20;
    currentOps.push(
      `${bgRgb} rg ${marginX} ${cursorY - headerH} ${usableWidth} ${headerH} re f`,
    );
    currentOps.push(
      `0.820 0.855 0.902 RG 0.6 w ${marginX} ${cursorY - headerH} ${usableWidth} ${headerH} re S`,
    );
    let colX = marginX;
    for (const col of columns) {
      currentOps.push(`${textRgb} rg`);
      currentOps.push(
        `BT /F2 8 Tf ${colX + 5} ${cursorY - 13} Td ${encodeWinAnsiPdfText(col.label.toUpperCase())} Tj ET`,
      );
      colX += col.width;
    }
    cursorY -= headerH;
  };

  const startNewPage = (isFirst: boolean) => {
    if (currentOps.length > 0) {
      pages.push(currentOps);
    }
    currentOps = [];
    cursorY = topY;

    // Faixa superior Colorido Premium BabyCare (roxo)
    currentOps.push(
      `0.486 0.227 0.929 rg 0 ${pageHeight - 8} ${pageWidth} 8 re f`,
    );

    if (isFirst) {
      currentOps.push("0.090 0.145 0.329 rg");
      currentOps.push(
        `BT /F2 16 Tf ${marginX} ${cursorY - 4} Td ${encodeWinAnsiPdfText("BabyCare — Carteirinha Digital de Vacinação")} Tj ET`,
      );
      currentOps.push("0.392 0.455 0.545 rg");
      currentOps.push(
        `BT /F1 8.5 Tf ${marginX} ${cursorY - 18} Td ${encodeWinAnsiPdfText(`Emitido localmente em ${generatedLabel} (${input.timeZone})  ·  Calendário de referência: ${input.plan.metadata.version} (atualizado em ${formatIsoDateBR(input.plan.metadata.updatedAt)})`)} Tj ET`,
      );
      cursorY -= 26;
      currentOps.push(
        `0.867 0.839 0.996 RG 1 w ${marginX} ${cursorY} m ${pageWidth - marginX} ${cursorY} l S`,
      );
      cursorY -= 12;
    } else {
      currentOps.push("0.090 0.145 0.329 rg");
      currentOps.push(
        `BT /F2 10.5 Tf ${marginX} ${cursorY - 2} Td ${encodeWinAnsiPdfText(`BabyCare · Carteirinha de Vacinação — ${fullName}`)} Tj ET`,
      );
      currentOps.push("0.392 0.455 0.545 rg");
      currentOps.push(
        `BT /F1 8 Tf ${marginX} ${cursorY - 14} Td ${encodeWinAnsiPdfText(`Continuação  ·  ${input.plan.metadata.version}  ·  Emitido em ${generatedLabel}`)} Tj ET`,
      );
      cursorY -= 22;
      currentOps.push(
        `0.886 0.910 0.941 RG 0.8 w ${marginX} ${cursorY} m ${pageWidth - marginX} ${cursorY} l S`,
      );
      cursorY -= 10;

      if (activeTableHeaderRepeat) {
        activeTableHeaderRepeat();
      }
    }
  };

  const ensureSpace = (neededPoints: number) => {
    if (cursorY - neededPoints < bottomY) {
      startNewPage(false);
    }
  };

  const drawSectionHeading = (
    title: string,
    subtitle: string,
    bgRgb: string,
    borderRgb: string,
    titleRgb: string,
  ) => {
    activeTableHeaderRepeat = null;
    ensureSpace(58);
    cursorY -= 6;
    const boxH = 30;
    currentOps.push(
      `${bgRgb} rg ${marginX} ${cursorY - boxH} ${usableWidth} ${boxH} re f`,
    );
    currentOps.push(
      `${borderRgb} RG 0.8 w ${marginX} ${cursorY - boxH} ${usableWidth} ${boxH} re S`,
    );
    currentOps.push(`${titleRgb} rg`);
    currentOps.push(
      `BT /F2 10 Tf ${marginX + 8} ${cursorY - 12} Td ${encodeWinAnsiPdfText(title)} Tj ET`,
    );
    currentOps.push("0.278 0.333 0.412 rg");
    currentOps.push(
      `BT /F1 8 Tf ${marginX + 8} ${cursorY - 24} Td ${encodeWinAnsiPdfText(subtitle)} Tj ET`,
    );
    cursorY -= boxH + 4;
  };

  const drawTableRow = (
    columns: readonly PdfTableColumn[],
    cells: readonly string[],
    opts?: {
      zebra?: boolean;
      highlightRgb?: string;
      statusColorRgb?: string;
      statusColIndex?: number;
      boldFirstCol?: boolean;
    },
  ) => {
    const wrappedCells = columns.map((col, idx) => {
      const text = cells[idx] ?? "";
      const lines = wrapText(text, col.maxChars);
      return lines.length > 0 ? lines : ["Não informado"];
    });
    const maxLines = Math.max(...wrappedCells.map((l) => l.length));
    const lineH = 10.5;
    const padY = 6;
    const rowH = Math.max(20, maxLines * lineH + padY * 2);

    ensureSpace(rowH + 2);

    const rowBottom = cursorY - rowH;
    if (opts?.highlightRgb) {
      currentOps.push(
        `${opts.highlightRgb} rg ${marginX} ${rowBottom} ${usableWidth} ${rowH} re f`,
      );
    } else if (opts?.zebra) {
      currentOps.push(
        `0.976 0.984 0.992 rg ${marginX} ${rowBottom} ${usableWidth} ${rowH} re f`,
      );
    }

    // Borda inferior e divisórias verticais sutis
    currentOps.push(
      `0.886 0.910 0.941 RG 0.5 w ${marginX} ${rowBottom} ${usableWidth} ${rowH} re S`,
    );

    let colX = marginX;
    for (let idx = 0; idx < columns.length; idx += 1) {
      const col = columns[idx]!;
      const lines = wrappedCells[idx]!;
      if (idx > 0) {
        currentOps.push(
          `0.925 0.941 0.961 RG 0.4 w ${colX} ${rowBottom} m ${colX} ${cursorY} l S`,
        );
      }

      const isStatus = opts?.statusColIndex === idx;
      const font =
        (idx === 0 && opts?.boldFirstCol) || isStatus ? "/F2" : "/F1";
      const color = isStatus
        ? (opts?.statusColorRgb ?? "0.090 0.145 0.329")
        : idx === 0
          ? "0.090 0.145 0.329"
          : "0.278 0.333 0.412";

      currentOps.push(`${color} rg`);
      for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
        const textY = cursorY - padY - 7.5 - lineIdx * lineH;
        currentOps.push(
          `BT ${font} 8.2 Tf ${colX + 5} ${textY.toFixed(1)} Td ${encodeWinAnsiPdfText(lines[lineIdx]!)} Tj ET`,
        );
      }

      colX += col.width;
    }

    cursorY = rowBottom;
  };

  // === Página 1 ===
  startNewPage(true);

  // Bloco de identificação da criança
  const idBoxH = 38;
  currentOps.push(
    `0.980 0.973 1.000 rg ${marginX} ${cursorY - idBoxH} ${usableWidth} ${idBoxH} re f`,
  );
  currentOps.push(
    `0.867 0.839 0.996 RG 0.8 w ${marginX} ${cursorY - idBoxH} ${usableWidth} ${idBoxH} re S`,
  );
  currentOps.push("0.090 0.145 0.329 rg");
  currentOps.push(
    `BT /F2 11 Tf ${marginX + 10} ${cursorY - 14} Td ${encodeWinAnsiPdfText(`Criança: ${fullName}`)} Tj ET`,
  );
  currentOps.push("0.278 0.333 0.412 rg");
  currentOps.push(
    `BT /F1 8.8 Tf ${marginX + 10} ${cursorY - 29} Td ${encodeWinAnsiPdfText(
      `Família: ${input.familyName}   ·   Data de nascimento: ${
        input.babyBirthDate
          ? formatIsoDateBR(input.babyBirthDate)
          : "Não informada"
      }${ageLabel ? ` (${ageLabel})` : ""}`,
    )} Tj ET`,
  );
  cursorY -= idBoxH + 10;

  // 4 Cards de resumo reais (lado a lado na largura paisagem)
  const cards = [
    {
      title: "Doses aplicadas (confirmadas)",
      value: String(sortedApplied.length),
      sub: `de ${input.plan.summary.totalRoutine} previstas de rotina`,
      bg: "0.925 0.992 0.961",
      border: "0.655 0.953 0.816",
      text: "0.024 0.373 0.275",
    },
    {
      title: "Com comprovante anexado",
      value: String(withReceiptCount),
      sub: "documento privado no BabyCare",
      bg: "0.961 0.953 1.000",
      border: "0.867 0.839 0.996",
      text: "0.427 0.157 0.851",
    },
    {
      title: "Sem comprovante anexado",
      value: String(withoutReceiptCount),
      sub: "informadas pelos responsáveis",
      bg: "1.000 0.984 0.922",
      border: "0.992 0.902 0.541",
      text: "0.573 0.251 0.055",
    },
    {
      title: "Pendentes / futuras (NÃO APLICADAS)",
      value: String(nonAppliedSlots.length),
      sub: `${input.plan.summary.overdueReview} para conferir · ${input.plan.summary.inWindow} no período`,
      bg: "0.973 0.980 0.988",
      border: "0.886 0.910 0.941",
      text: "0.090 0.145 0.329",
    },
  ];

  const cardGap = 10;
  const cardW = (usableWidth - cardGap * 3) / 4;
  const cardH = 48;
  for (let i = 0; i < cards.length; i += 1) {
    const c = cards[i]!;
    const cx = marginX + i * (cardW + cardGap);
    const cy = cursorY - cardH;
    currentOps.push(`${c.bg} rg ${cx.toFixed(1)} ${cy} ${cardW.toFixed(1)} ${cardH} re f`);
    currentOps.push(
      `${c.border} RG 0.8 w ${cx.toFixed(1)} ${cy} ${cardW.toFixed(1)} ${cardH} re S`,
    );
    currentOps.push(`${c.text} rg`);
    currentOps.push(
      `BT /F2 7.5 Tf ${(cx + 8).toFixed(1)} ${cursorY - 13} Td ${encodeWinAnsiPdfText(c.title)} Tj ET`,
    );
    currentOps.push(
      `BT /F2 16 Tf ${(cx + 8).toFixed(1)} ${cursorY - 31} Td ${encodeWinAnsiPdfText(c.value)} Tj ET`,
    );
    currentOps.push("0.392 0.455 0.545 rg");
    currentOps.push(
      `BT /F1 7.2 Tf ${(cx + 8).toFixed(1)} ${cursorY - 42} Td ${encodeWinAnsiPdfText(c.sub)} Tj ET`,
    );
  }
  cursorY -= cardH + 8;

  // Legenda compacta
  currentOps.push("0.392 0.455 0.545 rg");
  currentOps.push(
    `BT /F1 7.8 Tf ${marginX} ${cursorY - 6} Td ${encodeWinAnsiPdfText(
      "Legenda:  [Aplicada] dose confirmada pelos responsáveis   ·   [Revisão] requer conferência no pediatra/sala de vacina   ·   [NÃO APLICADA] previsão do calendário (não comprova aplicação)",
    )} Tj ET`,
  );
  cursorY -= 14;

  // === SEÇÃO 1: VACINAS APLICADAS (CONFIRMADAS) ===
  drawSectionHeading(
    `1. VACINAS APLICADAS (CONFIRMADAS) — ${sortedApplied.length} registro(s)`,
    "Somente doses efetivamente confirmadas pelos responsáveis constam nesta tabela. Campos sem registro são marcados como 'Não informado'.",
    "0.925 0.992 0.961",
    "0.655 0.953 0.816",
    "0.024 0.373 0.275",
  );

  if (sortedApplied.length === 0) {
    ensureSpace(24);
    currentOps.push("0.392 0.455 0.545 rg");
    currentOps.push(
      `BT /F1 9 Tf ${marginX + 6} ${cursorY - 12} Td ${encodeWinAnsiPdfText("Nenhuma vacina aplicada confirmada até o momento.")} Tj ET`,
    );
    cursorY -= 24;
  } else {
    const drawAppliedHeader = () =>
      drawTableHeader(
        APPLIED_TABLE_COLUMNS,
        "0.945 0.961 0.976",
        "0.200 0.255 0.333",
      );
    activeTableHeaderRepeat = drawAppliedHeader;
    drawAppliedHeader();

    sortedApplied.forEach((item, index) => {
      const hasReceipt = hasReceiptAttachment(item);
      const vaccineCell = [
        item.vaccine_name,
        item.is_historical_entry ? "(Dose histórica)" : "",
        item.notes ? `Obs.: ${item.notes}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const doseCell = item.dose_label || "Não informado";
      const dateCell = `${formatIsoDateBR(item.administered_on)}${
        item.administered_time ? `\n${item.administered_time.slice(0, 5)}` : ""
      }`;

      const statusParts: string[] = ["Aplicada"];
      if (item.needs_review) {
        statusParts.push("Revisão necessária");
      } else if (item.verification_status) {
        statusParts.push(
          VACCINE_VERIFICATION_LABELS_PT_BR[item.verification_status],
        );
      }
      statusParts.push(hasReceipt ? "Com comprovante" : "Sem comprovante");
      const statusCell = statusParts.join("\n");

      const manufParts: string[] = [];
      if (item.manufacturer) manufParts.push(item.manufacturer);
      if (item.lot_number) manufParts.push(`Lote: ${item.lot_number}`);
      const manufCell =
        manufParts.length > 0 ? manufParts.join("\n") : "Não informado";

      const locationText =
        item.clinic_or_location ||
        (item.location_type
          ? VACCINE_LOCATION_TYPE_LABELS_PT_BR[item.location_type]
          : null);
      const profText = item.doctor_label ?? item.professional_name ?? null;
      const locParts: string[] = [];
      if (locationText) locParts.push(locationText);
      if (profText) locParts.push(profText);
      const locCell =
        locParts.length > 0 ? locParts.join("\n") : "Não informado";

      drawTableRow(
        APPLIED_TABLE_COLUMNS,
        [vaccineCell, doseCell, dateCell, statusCell, manufCell, locCell],
        {
          zebra: index % 2 === 1,
          highlightRgb: item.needs_review ? "0.996 0.949 0.949" : undefined,
          statusColIndex: 3,
          statusColorRgb: item.needs_review
            ? "0.725 0.110 0.110"
            : "0.024 0.373 0.275",
          boldFirstCol: true,
        },
      );
    });
  }

  cursorY -= 10;

  // === SEÇÃO 2: DOSES FUTURAS / PENDENTES (NÃO APLICADAS) ===
  drawSectionHeading(
    `2. DOSES FUTURAS / PENDENTES (NÃO APLICADAS) — ${input.plan.metadata.shortName}`,
    "ATENÇÃO: Os itens abaixo NÃO foram aplicados. Servem apenas como referência de acompanhamento conforme a data de nascimento.",
    "1.000 0.984 0.922",
    "0.992 0.902 0.541",
    "0.573 0.251 0.055",
  );

  if (nonAppliedSlots.length === 0) {
    ensureSpace(24);
    currentOps.push("0.024 0.373 0.275 rg");
    currentOps.push(
      `BT /F2 9 Tf ${marginX + 6} ${cursorY - 12} Td ${encodeWinAnsiPdfText(`Todas as doses de rotina previstas no ${input.plan.metadata.shortName} constam como aplicadas.`)} Tj ET`,
    );
    cursorY -= 24;
  } else {
    const drawPendingHeader = () =>
      drawTableHeader(
        PENDING_TABLE_COLUMNS,
        "0.996 0.969 0.878",
        "0.573 0.251 0.055",
      );
    activeTableHeaderRepeat = drawPendingHeader;
    drawPendingHeader();

    nonAppliedSlots.forEach((slot, index) => {
      const name = slot.catalogItem?.displayName ?? slot.rule.vaccineCode;
      const dateStr = slot.recommendedDateIso
        ? formatIsoDateBR(slot.recommendedDateIso)
        : "Não informada";
      const statusText = `NÃO APLICADA · ${slot.statusLabel}`;

      drawTableRow(
        PENDING_TABLE_COLUMNS,
        [
          slot.rule.phaseLabel,
          name,
          slot.rule.doseDisplayLabel,
          dateStr,
          statusText,
        ],
        {
          zebra: index % 2 === 1,
          statusColIndex: 4,
          statusColorRgb:
            slot.status === "overdue_review"
              ? "0.706 0.325 0.035"
              : "0.392 0.455 0.545",
          boldFirstCol: false,
        },
      );
    });
  }

  activeTableHeaderRepeat = null;
  pages.push(currentOps);

  // Rodapé legal obrigatório + paginação em TODAS as páginas
  const totalPages = pages.length;
  for (let p = 0; p < totalPages; p += 1) {
    const ops = pages[p]!;
    ops.push(
      `0.886 0.910 0.941 RG 0.6 w ${marginX} 44 m ${pageWidth - marginX} 44 l S`,
    );
    ops.push("0.278 0.333 0.412 rg");
    ops.push(
      `BT /F1 7.6 Tf ${marginX} 33 Td ${encodeWinAnsiPdfText(VACCINE_PDF_LEGAL_FOOTER)} Tj ET`,
    );
    ops.push("0.392 0.455 0.545 rg");
    ops.push(
      `BT /F1 7.6 Tf ${marginX} 21 Td ${encodeWinAnsiPdfText(`BabyCare · Uso privado familiar (LGPD) · Fonte: ${input.plan.metadata.version} · Página ${p + 1} de ${totalPages}`)} Tj ET`,
    );
  }

  // Montagem dos objetos PDF 1.4
  const objects: string[] = [];
  const pageObjNumbers: number[] = [];

  for (let i = 0; i < totalPages; i += 1) {
    pageObjNumbers.push(5 + i * 2);
  }

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNumbers.map((n) => `${n} 0 R`).join(" ")}] /Count ${totalPages} >>\nendobj\n`,
  );
  objects.push(
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
  );
  objects.push(
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
  );

  for (let i = 0; i < totalPages; i += 1) {
    const pageObj = 5 + i * 2;
    const contentObj = 6 + i * 2;
    const stream = pages[i]!.join("\n") + "\n";
    objects.push(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentObj} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}endstream\nendobj\n`,
    );
  }

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // obj 0 free
  let offset = 0;

  const headerBytes = encoder.encode("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  chunks.push(headerBytes);
  offset += headerBytes.length;

  for (const objStr of objects) {
    offsets.push(offset);
    const objBytes = encoder.encode(objStr);
    chunks.push(objBytes);
    offset += objBytes.length;
  }

  const xrefOffset = offset;
  let xref = `xref\n0 ${objects.length + 1}\n`;
  xref += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]!).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  chunks.push(encoder.encode(xref));

  const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const pdf = new Uint8Array(totalLength);
  let pos = 0;
  for (const c of chunks) {
    pdf.set(c, pos);
    pos += c.length;
  }
  return pdf;
}

/**
 * Gera HTML A4 PAISAGEM limpo para impressão local (zero requisições externas),
 * espelhando a estrutura do PDF com cards de resumo, tabelas e rodapé informativo.
 */
export function buildVaccinationCardPrintHtml(
  input: VaccinationCardExportInput,
): string {
  const generatedAt = input.generatedAt ?? new Date();
  const generatedLabel = formatDateTimeBR(
    generatedAt.toISOString(),
    input.timeZone,
  );
  const ageLabel = input.babyBirthDate
    ? formatBabyAgePtBr(input.babyBirthDate, generatedAt, input.timeZone)
    : null;

  const sortedApplied = [...input.vaccines]
    .filter((v) => !v.deleted_at)
    .sort((a, b) => a.administered_on.localeCompare(b.administered_on));

  const withReceiptCount = sortedApplied.filter((v) =>
    hasReceiptAttachment(v),
  ).length;
  const withoutReceiptCount = sortedApplied.length - withReceiptCount;

  const nonAppliedSlots = input.plan.slots.filter(
    (s) => !s.appliedRecord && !s.rule.isConditional,
  );

  const appliedRows =
    sortedApplied.length === 0
      ? `<tr><td colspan="6" style="padding:12px;color:#64748B;">Nenhuma aplicação confirmada registrada até o momento.</td></tr>`
      : sortedApplied
          .map((item) => {
            const hasReceipt = hasReceiptAttachment(item);
            const locationText =
              item.clinic_or_location ||
              (item.location_type
                ? VACCINE_LOCATION_TYPE_LABELS_PT_BR[item.location_type]
                : null);
            const prof = item.doctor_label ?? item.professional_name ?? null;
            const manufLot = [
              item.manufacturer ?? null,
              item.lot_number ? `Lote: ${item.lot_number}` : null,
            ].filter(Boolean);
            const locProf = [locationText, prof].filter(Boolean);
            return `<tr>
              <td><strong>${escapeHtml(item.vaccine_name)}</strong>${
                item.is_historical_entry ? " <em>(Histórica)</em>" : ""
              }${item.notes ? `<br/><small>Obs.: ${escapeHtml(item.notes)}</small>` : ""}</td>
              <td>${escapeHtml(item.dose_label ?? "Não informado")}</td>
              <td>${escapeHtml(formatIsoDateBR(item.administered_on))}${
                item.administered_time
                  ? `<br/><small>${escapeHtml(item.administered_time.slice(0, 5))}</small>`
                  : ""
              }</td>
              <td><strong>${item.needs_review ? "Revisão necessária" : "Aplicada"}</strong><br/><small>${escapeHtml(
                item.verification_status
                  ? VACCINE_VERIFICATION_LABELS_PT_BR[item.verification_status]
                  : "Informado",
              )} · ${hasReceipt ? "Com comprovante" : "Sem comprovante"}</small></td>
              <td>${
                manufLot.length > 0
                  ? manufLot.map((p) => escapeHtml(p!)).join("<br/>")
                  : "Não informado"
              }</td>
              <td>${
                locProf.length > 0
                  ? locProf.map((p) => escapeHtml(p!)).join("<br/>")
                  : "Não informado"
              }</td>
            </tr>`;
          })
          .join("");

  const pendingRows =
    nonAppliedSlots.length === 0
      ? `<tr><td colspan="5" style="padding:12px;color:#059669;">Todas as doses de rotina deste calendário constam como aplicadas.</td></tr>`
      : nonAppliedSlots
          .map((slot) => {
            const name = slot.catalogItem?.displayName ?? slot.rule.vaccineCode;
            const dateStr = slot.recommendedDateIso
              ? formatIsoDateBR(slot.recommendedDateIso)
              : "Não informada";
            return `<tr>
              <td>${escapeHtml(slot.rule.phaseLabel)}</td>
              <td><strong>${escapeHtml(name)}</strong></td>
              <td>${escapeHtml(slot.rule.doseDisplayLabel)}</td>
              <td>${escapeHtml(dateStr)}</td>
              <td><strong>NÃO APLICADA</strong> · ${escapeHtml(slot.statusLabel)}</td>
            </tr>`;
          })
          .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Carteirinha de Vacinação — ${escapeHtml(input.babyName)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #172554; margin: 0; font-size: 10.5px; line-height: 1.4; }
    .top-bar { height: 6px; background: #7C3AED; border-radius: 4px; margin-bottom: 10px; }
    h1 { margin: 0; font-size: 17px; color: #172554; }
    .meta { margin-top: 6px; padding: 9px 12px; border: 1px solid #DDD6FE; background: #FAF8FF; border-radius: 10px; }
    .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 10px; }
    .card { border: 1px solid #E2E8F0; border-radius: 10px; padding: 8px 10px; background: #F8FAFC; }
    .card strong { display: block; font-size: 16px; margin-top: 2px; }
    .card.ok { background: #ECFDF5; border-color: #A7F3D0; color: #065F46; }
    .card.purple { background: #FAF8FF; border-color: #DDD6FE; color: #6D28D9; }
    .card.amber { background: #FFFBEB; border-color: #FDE68A; color: #92400E; }
    .legend { margin-top: 8px; font-size: 9.5px; color: #64748B; }
    h2 { margin: 14px 0 6px; font-size: 12.5px; color: #6D28D9; border-bottom: 1px solid #E2E8F0; padding-bottom: 4px; }
    .warn { background: #FFFBEB; border: 1px solid #FDE68A; padding: 7px 10px; border-radius: 8px; color: #92400E; margin-bottom: 6px; font-size: 10px; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th, td { border: 1px solid #E2E8F0; padding: 5px 7px; text-align: left; vertical-align: top; }
    th { background: #F1F5F9; font-size: 9.5px; text-transform: uppercase; color: #334155; }
    small { color: #64748B; }
    footer { margin-top: 14px; border-top: 1px solid #E2E8F0; padding-top: 8px; font-size: 9.5px; color: #64748B; }
  </style>
</head>
<body>
  <div class="top-bar"></div>
  <h1>BabyCare — Carteirinha Digital de Vacinação</h1>
  <div class="meta">
    <strong>Criança:</strong> ${escapeHtml(input.babyName)}${input.babyNickname && input.babyNickname !== input.babyName ? ` (${escapeHtml(input.babyNickname)})` : ""} ·
    <strong>Família:</strong> ${escapeHtml(input.familyName)} ·
    <strong>Nascimento:</strong> ${input.babyBirthDate ? escapeHtml(formatIsoDateBR(input.babyBirthDate)) : "Não informada"}${ageLabel ? ` (${escapeHtml(ageLabel)})` : ""}<br/>
    <strong>Calendário de referência:</strong> ${escapeHtml(input.plan.metadata.version)} (atualizado em ${escapeHtml(formatIsoDateBR(input.plan.metadata.updatedAt))}) ·
    <strong>Emitido localmente em:</strong> ${escapeHtml(generatedLabel)} (${escapeHtml(input.timeZone)})
  </div>

  <div class="cards">
    <div class="card ok"><span>Doses aplicadas</span><strong>${sortedApplied.length}</strong></div>
    <div class="card purple"><span>Com comprovante</span><strong>${withReceiptCount}</strong></div>
    <div class="card amber"><span>Sem comprovante</span><strong>${withoutReceiptCount}</strong></div>
    <div class="card"><span>Pendentes / futuras (não aplicadas)</span><strong>${nonAppliedSlots.length}</strong></div>
  </div>
  <p class="legend">Legenda: <strong>Aplicada</strong> = confirmada pelos responsáveis · <strong>NÃO APLICADA</strong> = previsão informativa do calendário (não comprova aplicação).</p>

  <h2>1. Vacinas Aplicadas (Confirmadas) — ${sortedApplied.length} registro(s)</h2>
  <table>
    <thead>
      <tr>
        <th>Vacina</th>
        <th>Dose</th>
        <th>Data</th>
        <th>Status</th>
        <th>Fabricante / Lote</th>
        <th>Local / Profissional</th>
      </tr>
    </thead>
    <tbody>${appliedRows}</tbody>
  </table>

  <h2>2. Doses Futuras / Pendentes (NÃO APLICADAS) — ${escapeHtml(input.plan.metadata.shortName)}</h2>
  <div class="warn"><strong>Atenção:</strong> os itens abaixo representam previsão informativa do calendário selecionado e <strong>NÃO foram aplicados</strong>.</div>
  <table>
    <thead>
      <tr>
        <th>Faixa etária</th>
        <th>Vacina</th>
        <th>Dose</th>
        <th>Data prevista</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>${pendingRows}</tbody>
  </table>

  <footer>
    <strong>Aviso importante:</strong> ${escapeHtml(VACCINE_PDF_LEGAL_FOOTER)} ${escapeHtml(VACCINE_CLINICAL_DISCLAIMER)}<br/>
    Documento privado gerado localmente no dispositivo (LGPD). Nenhum link público permanente foi criado.
  </footer>
</body>
</html>`;
}
