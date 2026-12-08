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

function wrapText(text: string, maxChars: number): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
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

/**
 * Gera um PDF 1.4 local e autocontido (A4, multipágina, acentuação pt-BR WinAnsi)
 * da Carteirinha Digital de Vacinação do BabyCare — sem envio de dados a terceiros
 * e sem criação de links públicos permanentes.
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

  const nonAppliedSlots = input.plan.slots.filter(
    (s) => !s.appliedRecord && !s.rule.isConditional,
  );

  // Página A4 em pontos: 595 x 842
  const pageWidth = 595;
  const pageHeight = 842;
  const marginX = 42;
  const topY = pageHeight - 44;
  const bottomY = 58;

  const pages: string[][] = [];
  let currentOps: string[] = [];
  let cursorY = topY;

  const startNewPage = (isFirst: boolean) => {
    if (currentOps.length > 0) {
      pages.push(currentOps);
    }
    currentOps = [];
    cursorY = topY;

    if (isFirst) {
      // Faixa superior Colorido Premium BabyCare (roxo suave)
      currentOps.push(
        `0.486 0.227 0.929 rg 0 ${pageHeight - 10} ${pageWidth} 10 re f`,
      );
      currentOps.push("0.090 0.145 0.329 rg");
      currentOps.push(
        `BT /F2 16 Tf ${marginX} ${cursorY} Td ${encodeWinAnsiPdfText("BabyCare — Carteirinha Digital de Vacinação")} Tj ET`,
      );
      cursorY -= 18;
      currentOps.push("0.392 0.455 0.545 rg");
      currentOps.push(
        `BT /F1 9 Tf ${marginX} ${cursorY} Td ${encodeWinAnsiPdfText(`Documento privado gerado localmente em ${generatedLabel} (${input.timeZone})`)} Tj ET`,
      );
      cursorY -= 14;
      currentOps.push(
        `0.886 0.910 0.941 RG 1 w ${marginX} ${cursorY} m ${pageWidth - marginX} ${cursorY} l S`,
      );
      cursorY -= 18;
    } else {
      currentOps.push("0.392 0.455 0.545 rg");
      currentOps.push(
        `BT /F1 8.5 Tf ${marginX} ${cursorY} Td ${encodeWinAnsiPdfText(`BabyCare · Carteirinha de Vacinação — ${input.babyName} (continuação)`)} Tj ET`,
      );
      cursorY -= 18;
    }
  };

  const ensureSpace = (neededPoints: number) => {
    if (cursorY - neededPoints < bottomY) {
      startNewPage(false);
    }
  };

  const writeLine = (
    text: string,
    opts?: {
      bold?: boolean;
      size?: number;
      color?: string;
      indent?: number;
      lineHeight?: number;
    },
  ) => {
    const size = opts?.size ?? 9.5;
    const lineHeight = opts?.lineHeight ?? Math.round(size * 1.45);
    const indent = opts?.indent ?? 0;
    const font = opts?.bold ? "/F2" : "/F1";
    const color = opts?.color ?? "0.090 0.145 0.329";
    ensureSpace(lineHeight + 2);
    currentOps.push(`${color} rg`);
    currentOps.push(
      `BT ${font} ${size} Tf ${marginX + indent} ${cursorY} Td ${encodeWinAnsiPdfText(text)} Tj ET`,
    );
    cursorY -= lineHeight;
  };

  const writeSectionTitle = (title: string, subtitle?: string) => {
    ensureSpace(34);
    cursorY -= 6;
    currentOps.push(
      `0.953 0.933 1.000 rg ${marginX} ${cursorY - 5} ${pageWidth - marginX * 2} 20 re f`,
    );
    currentOps.push("0.427 0.157 0.851 rg");
    currentOps.push(
      `BT /F2 10.5 Tf ${marginX + 8} ${cursorY + 1} Td ${encodeWinAnsiPdfText(title)} Tj ET`,
    );
    cursorY -= 20;
    if (subtitle) {
      writeLine(subtitle, { size: 8.5, color: "0.392 0.455 0.545" });
    }
    cursorY -= 4;
  };

  // Página 1
  startNewPage(true);

  // Bloco de identificação da criança
  const fullName = input.babyNickname
    ? `${input.babyName} (${input.babyNickname})`
    : input.babyName;
  writeLine(`Criança: ${fullName}`, { bold: true, size: 11 });
  writeLine(
    `Família: ${input.familyName}  ·  Nascimento: ${
      input.babyBirthDate ? formatIsoDateBR(input.babyBirthDate) : "Não informado"
    }${ageLabel ? ` (${ageLabel})` : ""}`,
    { size: 9.5, color: "0.278 0.333 0.412" },
  );
  writeLine(
    `Calendário de referência: ${input.plan.metadata.version}  ·  Atualização oficial: ${formatIsoDateBR(input.plan.metadata.updatedAt)}`,
    { size: 9, color: "0.278 0.333 0.412" },
  );
  writeLine(
    `Resumo: ${sortedApplied.length} dose(s) aplicada(s) confirmada(s)  ·  ${input.plan.summary.inWindow} no período  ·  ${input.plan.summary.upcoming} próxima(s)  ·  ${input.plan.summary.overdueReview + input.plan.summary.needsReview} para conferir/revisar`,
    { bold: true, size: 9, color: "0.020 0.588 0.412" },
  );

  // Seção 1: VACINAS APLICADAS (CONFIRMADAS)
  writeSectionTitle(
    `1. VACINAS APLICADAS (CONFIRMADAS) — ${sortedApplied.length} registro(s)`,
    "Somente doses efetivamente confirmadas pelos responsáveis aparecem nesta seção.",
  );

  if (sortedApplied.length === 0) {
    writeLine("Nenhuma aplicação confirmada registrada até o momento.", {
      size: 9.5,
      color: "0.392 0.455 0.545",
    });
  } else {
    for (const item of sortedApplied) {
      const hasReceipt = Boolean(
        item.receipt_storage_path ||
          (item.attachments && item.attachments.length > 0),
      );
      const header = `${formatIsoDateBR(item.administered_on)}${
        item.administered_time ? ` ${item.administered_time.slice(0, 5)}` : ""
      } — ${item.vaccine_name}${item.dose_label ? ` (${item.dose_label})` : ""}`;

      const detailParts: string[] = [];
      if (item.manufacturer) detailParts.push(`Fabricante: ${item.manufacturer}`);
      if (item.lot_number) detailParts.push(`Lote: ${item.lot_number}`);
      const locationText =
        item.clinic_or_location ||
        (item.location_type
          ? VACCINE_LOCATION_TYPE_LABELS_PT_BR[item.location_type]
          : null);
      if (locationText) detailParts.push(`Local: ${locationText}`);
      if (item.doctor_label || item.professional_name) {
        detailParts.push(
          `Profissional: ${item.doctor_label ?? item.professional_name}`,
        );
      }
      if (item.administration_route || item.anatomical_site) {
        detailParts.push(
          [item.administration_route, item.anatomical_site]
            .filter(Boolean)
            .join(" / "),
        );
      }

      const statusParts: string[] = [];
      if (item.verification_status) {
        statusParts.push(
          VACCINE_VERIFICATION_LABELS_PT_BR[item.verification_status],
        );
      }
      statusParts.push(
        hasReceipt ? "Comprovante anexado" : "Sem comprovante anexado",
      );
      if (item.is_historical_entry) statusParts.push("Dose histórica");
      if (item.needs_review) statusParts.push("REVISÃO NECESSÁRIA");

      const headerLines = wrapText(header, 88);
      const detailLines =
        detailParts.length > 0 ? wrapText(detailParts.join("  ·  "), 92) : [];
      const statusLines = wrapText(statusParts.join("  ·  "), 92);
      const notesLines = item.notes
        ? wrapText(`Obs.: ${item.notes}`, 92)
        : [];

      const blockHeight =
        (headerLines.length +
          detailLines.length +
          statusLines.length +
          notesLines.length) *
          13 +
        10;
      ensureSpace(blockHeight);

      for (const line of headerLines) {
        writeLine(line, { bold: true, size: 9.5, lineHeight: 13 });
      }
      for (const line of detailLines) {
        writeLine(line, {
          size: 8.5,
          color: "0.278 0.333 0.412",
          indent: 8,
          lineHeight: 12,
        });
      }
      for (const line of statusLines) {
        writeLine(line, {
          size: 8.2,
          color: item.needs_review
            ? "0.725 0.110 0.110"
            : "0.392 0.455 0.545",
          indent: 8,
          lineHeight: 12,
        });
      }
      for (const line of notesLines) {
        writeLine(line, {
          size: 8.2,
          color: "0.392 0.455 0.545",
          indent: 8,
          lineHeight: 12,
        });
      }

      cursorY -= 4;
      currentOps.push(
        `0.925 0.941 0.961 RG 0.6 w ${marginX} ${cursorY + 2} m ${pageWidth - marginX} ${cursorY + 2} l S`,
      );
      cursorY -= 4;
    }
  }

  // Seção 2: DOSES PREVISTAS / PENDENTES (NÃO APLICADAS) — estritamente separada
  writeSectionTitle(
    `2. DOSES FUTURAS / PENDENTES (NÃO APLICADAS) — ${input.plan.metadata.shortName}`,
    "ATENÇÃO: Os itens abaixo NÃO foram aplicados. Representam apenas previsão informativa do calendário selecionado.",
  );

  if (nonAppliedSlots.length === 0) {
    writeLine(
      `Todas as doses de rotina do calendário ${input.plan.metadata.shortName} constam como aplicadas.`,
      { size: 9, color: "0.020 0.588 0.412" },
    );
  } else {
    for (const slot of nonAppliedSlots) {
      const name = slot.catalogItem?.displayName ?? slot.rule.vaccineCode;
      const dateStr = slot.recommendedDateIso
        ? formatIsoDateBR(slot.recommendedDateIso)
        : "Definir nascimento";
      const lineText = `[NÃO APLICADA] ${slot.rule.phaseLabel} (${dateStr}) — ${name} · ${slot.rule.doseDisplayLabel} · Status: ${slot.statusLabel}`;
      for (const wrapped of wrapText(lineText, 94)) {
        writeLine(wrapped, {
          size: 8.5,
          color:
            slot.status === "overdue_review"
              ? "0.706 0.325 0.035"
              : "0.278 0.333 0.412",
          lineHeight: 12,
        });
      }
    }
  }

  // Aviso informativo final
  cursorY -= 8;
  ensureSpace(44);
  currentOps.push(
    `0.886 0.910 0.941 RG 0.8 w ${marginX} ${cursorY + 6} m ${pageWidth - marginX} ${cursorY + 6} l S`,
  );
  for (const line of wrapText(`Aviso importante: ${VACCINE_CLINICAL_DISCLAIMER}`, 96)) {
    writeLine(line, { size: 8, color: "0.392 0.455 0.545", lineHeight: 11 });
  }

  pages.push(currentOps);

  // Rodapé com numeração de páginas em todas as páginas
  const totalPages = pages.length;
  for (let p = 0; p < totalPages; p += 1) {
    const ops = pages[p]!;
    ops.push("0.392 0.455 0.545 rg");
    ops.push(
      `BT /F1 8 Tf ${marginX} 28 Td ${encodeWinAnsiPdfText(`BabyCare · Uso privado familiar (LGPD) — Página ${p + 1} de ${totalPages}`)} Tj ET`,
    );
  }

  // Montagem dos objetos PDF 1.4
  // 1: Catalog, 2: Pages, 3: Font F1 (Helvetica), 4: Font F2 (Helvetica-Bold)
  // Para cada página i: obj (5 + 2*i) = Page, obj (6 + 2*i) = Content stream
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
 * Gera HTML A4 limpo para impressão local via iframe isolado (zero requisições externas).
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

  const nonAppliedSlots = input.plan.slots.filter(
    (s) => !s.appliedRecord && !s.rule.isConditional,
  );

  const appliedRows =
    sortedApplied.length === 0
      ? `<tr><td colspan="6" style="padding:12px;color:#64748B;">Nenhuma aplicação confirmada registrada até o momento.</td></tr>`
      : sortedApplied
          .map((item) => {
            const hasReceipt = Boolean(
              item.receipt_storage_path ||
                (item.attachments && item.attachments.length > 0),
            );
            const locationText =
              item.clinic_or_location ||
              (item.location_type
                ? VACCINE_LOCATION_TYPE_LABELS_PT_BR[item.location_type]
                : "—");
            const prof =
              item.doctor_label ?? item.professional_name ?? "—";
            return `<tr>
              <td>${escapeHtml(formatIsoDateBR(item.administered_on))}</td>
              <td><strong>${escapeHtml(item.vaccine_name)}</strong>${
                item.is_historical_entry ? " <em>(Histórica)</em>" : ""
              }</td>
              <td>${escapeHtml(item.dose_label ?? "—")}</td>
              <td>${escapeHtml(item.manufacturer ?? "—")}<br/><small>Lote: ${escapeHtml(item.lot_number ?? "—")}</small></td>
              <td>${escapeHtml(locationText)}<br/><small>${escapeHtml(prof)}</small></td>
              <td>${escapeHtml(
                item.verification_status
                  ? VACCINE_VERIFICATION_LABELS_PT_BR[item.verification_status]
                  : "Informado",
              )}<br/><small>${hasReceipt ? "Com comprovante" : "Sem comprovante"}</small></td>
            </tr>`;
          })
          .join("");

  const pendingRows =
    nonAppliedSlots.length === 0
      ? `<tr><td colspan="4" style="padding:12px;color:#059669;">Todas as doses de rotina deste calendário constam como aplicadas.</td></tr>`
      : nonAppliedSlots
          .map((slot) => {
            const name = slot.catalogItem?.displayName ?? slot.rule.vaccineCode;
            const dateStr = slot.recommendedDateIso
              ? formatIsoDateBR(slot.recommendedDateIso)
              : "—";
            return `<tr>
              <td>${escapeHtml(slot.rule.phaseLabel)}</td>
              <td>${escapeHtml(dateStr)}</td>
              <td><strong>${escapeHtml(name)}</strong> · ${escapeHtml(slot.rule.doseDisplayLabel)}</td>
              <td><strong>NÃO APLICADA</strong> — ${escapeHtml(slot.statusLabel)}</td>
            </tr>`;
          })
          .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Carteirinha de Vacinação — ${escapeHtml(input.babyName)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #172554; margin: 0; font-size: 11px; line-height: 1.45; }
    .top-bar { height: 6px; background: #7C3AED; border-radius: 4px; margin-bottom: 12px; }
    h1 { margin: 0; font-size: 18px; color: #172554; }
    .meta { margin-top: 6px; padding: 10px 12px; border: 1px solid #DDD6FE; background: #FAF8FF; border-radius: 10px; }
    h2 { margin: 16px 0 6px; font-size: 13px; color: #6D28D9; border-bottom: 1px solid #E2E8F0; padding-bottom: 4px; }
    .warn { background: #FFFBEB; border: 1px solid #FDE68A; padding: 8px 10px; border-radius: 8px; color: #92400E; margin-bottom: 8px; font-size: 10.5px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th, td { border: 1px solid #E2E8F0; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #F8FAFC; font-size: 10px; text-transform: uppercase; color: #475569; }
    small { color: #64748B; }
    footer { margin-top: 16px; border-top: 1px solid #E2E8F0; padding-top: 8px; font-size: 9.5px; color: #64748B; }
  </style>
</head>
<body>
  <div class="top-bar"></div>
  <h1>BabyCare — Carteirinha Digital de Vacinação</h1>
  <div class="meta">
    <strong>Criança:</strong> ${escapeHtml(input.babyName)}${input.babyNickname ? ` (${escapeHtml(input.babyNickname)})` : ""} ·
    <strong>Família:</strong> ${escapeHtml(input.familyName)}<br/>
    <strong>Nascimento:</strong> ${input.babyBirthDate ? escapeHtml(formatIsoDateBR(input.babyBirthDate)) : "Não informado"}${ageLabel ? ` (${escapeHtml(ageLabel)})` : ""} ·
    <strong>Calendário:</strong> ${escapeHtml(input.plan.metadata.version)}<br/>
    <strong>Gerado localmente em:</strong> ${escapeHtml(generatedLabel)} (${escapeHtml(input.timeZone)})
  </div>

  <h2>1. Vacinas Aplicadas (Confirmadas) — ${sortedApplied.length} registro(s)</h2>
  <table>
    <thead>
      <tr>
        <th>Data</th>
        <th>Vacina</th>
        <th>Dose</th>
        <th>Fabricante / Lote</th>
        <th>Local / Profissional</th>
        <th>Conferência</th>
      </tr>
    </thead>
    <tbody>${appliedRows}</tbody>
  </table>

  <h2>2. Doses Futuras / Pendentes (NÃO APLICADAS) — ${escapeHtml(input.plan.metadata.shortName)}</h2>
  <div class="warn"><strong>Atenção:</strong> os itens abaixo representam previsão informativa do calendário selecionado e <strong>NÃO foram aplicados</strong>.</div>
  <table>
    <thead>
      <tr>
        <th>Faixa</th>
        <th>Data prevista</th>
        <th>Vacina / Dose</th>
        <th>Situação</th>
      </tr>
    </thead>
    <tbody>${pendingRows}</tbody>
  </table>

  <footer>
    <strong>Aviso importante:</strong> ${escapeHtml(VACCINE_CLINICAL_DISCLAIMER)}<br/>
    Documento privado gerado localmente no dispositivo (LGPD). Nenhum link público permanente foi criado.
  </footer>
</body>
</html>`;
}
