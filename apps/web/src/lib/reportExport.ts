import {
  DIAPER_KIND_LABELS_PT_BR,
  FEEDING_TYPE_LABELS_PT_BR,
  FEEDING_UNIT_LABELS_PT_BR,
  type TimelineEventRecord,
} from "@babycare/types";
import {
  REPORT_CATEGORY_LABELS_PT_BR,
  calculateCompletedSleepSeconds,
  formatDateTimeBR,
  formatDurationPtBr,
  type PeriodComparisonSummary,
  type ReportAnalyticsResult,
} from "@babycare/domain";

export function describeReportEventTypeAndValue(ev: TimelineEventRecord): {
  typeLabel: string;
  valueLabel: string;
} {
  switch (ev.event_type) {
    case "sleep": {
      const kind =
        ev.sleep?.sleep_type === "night" ? "Sono noturno" : "Soneca";
      if (!ev.ended_at) {
        return { typeLabel: kind, valueLabel: "Em andamento" };
      }
      const sec = calculateCompletedSleepSeconds({
        startedAt: ev.occurred_at,
        endedAt: ev.ended_at,
      });
      return {
        typeLabel: kind,
        valueLabel:
          sec === null
            ? "—"
            : sec < 60
              ? `${sec}s`
              : formatDurationPtBr(sec),
      };
    }
    case "feeding": {
      const typeLabel = ev.feeding
        ? FEEDING_TYPE_LABELS_PT_BR[ev.feeding.feeding_type]
        : "Alimentação";
      if (
        ev.feeding?.amount !== null &&
        ev.feeding?.amount !== undefined &&
        ev.feeding?.unit
      ) {
        return {
          typeLabel,
          valueLabel: `${ev.feeding.amount} ${FEEDING_UNIT_LABELS_PT_BR[ev.feeding.unit]}`,
        };
      }
      const breastSec =
        (ev.feeding?.left_duration_sec ?? 0) +
        (ev.feeding?.right_duration_sec ?? 0);
      if (breastSec > 0) {
        return { typeLabel, valueLabel: formatDurationPtBr(breastSec) };
      }
      return {
        typeLabel,
        valueLabel: ev.feeding?.food_description || "Registrado",
      };
    }
    case "diaper": {
      const kind = ev.diaper
        ? DIAPER_KIND_LABELS_PT_BR[ev.diaper.diaper_kind]
        : "Troca";
      return {
        typeLabel: kind,
        valueLabel: ev.diaper?.rash_observed ? "Com assadura" : "1 troca",
      };
    }
    case "bath":
      return {
        typeLabel: ev.subtype || "Banho / higiene",
        valueLabel: "1 reg.",
      };
    case "medication": {
      const name = ev.medication?.medication_name || "Medicamento";
      const dose =
        ev.medication?.dose_value !== null &&
        ev.medication?.dose_value !== undefined
          ? `${ev.medication.dose_value}${ev.medication.dose_unit ? ` ${ev.medication.dose_unit}` : ""}`
          : "Registrado";
      return { typeLabel: name, valueLabel: dose };
    }
    case "activity": {
      let valueLabel = "1 reg.";
      if (ev.ended_at) {
        const sec = calculateCompletedSleepSeconds({
          startedAt: ev.occurred_at,
          endedAt: ev.ended_at,
        });
        if (sec && sec > 0) valueLabel = formatDurationPtBr(sec);
      }
      return {
        typeLabel: ev.subtype || "Atividade / passeio",
        valueLabel,
      };
    }
    case "health_note": {
      const temp = ev.health?.temperature_celsius;
      const parts: string[] = [];
      if (ev.health?.mood) parts.push(ev.health.mood);
      if (ev.health?.symptoms && ev.health.symptoms.length > 0) {
        parts.push(ev.health.symptoms.join(", "));
      }
      return {
        typeLabel: parts.join(" · ") || "Observação de saúde",
        valueLabel:
          temp !== null && temp !== undefined
            ? `${temp.toFixed(1).replace(".", ",")} °C`
            : "Sem temperatura",
      };
    }
  }
}

export interface ReportExportInput {
  familyName: string;
  babyName: string;
  report: ReportAnalyticsResult;
  comparison?: PeriodComparisonSummary | null;
  generatedAt?: Date;
}

function csvCell(raw: string | number | null | undefined): string {
  const s = raw === null || raw === undefined ? "" : String(raw);
  if (/[;"\r\n,]/.test(s)) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

/**
 * Gera CSV (UTF-8 com BOM e separador ';' compatível com Excel pt-BR)
 * contendo os filtros ativos, resumo de médias diárias e histórico detalhado filtrado.
 */
export function buildReportCsvContent(input: ReportExportInput): string {
  const generatedAt = input.generatedAt ?? new Date();
  const generatedLabel = formatDateTimeBR(
    generatedAt.toISOString(),
    input.report.timeZone,
  );

  const lines: string[] = [];
  lines.push(
    ["BabyCare — Relatório Privado de Rotina", input.babyName, input.familyName]
      .map(csvCell)
      .join(";"),
  );
  lines.push(
    [
      "Período inclusivo",
      `${input.report.startDateBr} até ${input.report.endDateBr}`,
      `${input.report.calendarDaysCount} dia(s)`,
      `Gerado em ${generatedLabel}`,
    ]
      .map(csvCell)
      .join(";"),
  );
  lines.push("");

  // Resumo por macrocategoria
  lines.push(["Macrocategoria", "Total no período", "Média por dia", "Dias com registro"].map(csvCell).join(";"));
  for (const row of input.report.categoryTotals) {
    lines.push(
      [
        row.label,
        row.count,
        row.dailyAverage.toFixed(2).replace(".", ","),
        row.daysWithRecords,
      ]
        .map(csvCell)
        .join(";"),
    );
  }
  lines.push("");

  // Histórico detalhado filtrado
  lines.push(
    ["Data/Hora", "Categoria", "Tipo", "Valor", "Observação", "Autor"]
      .map(csvCell)
      .join(";"),
  );

  for (const ev of input.report.filteredEvents) {
    const desc = describeReportEventTypeAndValue(ev);
    lines.push(
      [
        formatDateTimeBR(ev.occurred_at, input.report.timeZone),
        REPORT_CATEGORY_LABELS_PT_BR[ev.event_type],
        desc.typeLabel,
        desc.valueLabel,
        ev.notes ?? "",
        ev.author_name,
      ]
        .map(csvCell)
        .join(";"),
    );
  }

  // Prefixo BOM UTF-8 para abertura correta de acentos no Excel Brasil
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function encodeWinAnsiPdfText(input: string): string {
  const normalized = input.replace(/\r?\n/g, " ");
  let out = "(";
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    let byte = 0x3f;
    if (code >= 0x20 && code <= 0x7e) byte = code;
    else if (code >= 0xa0 && code <= 0xff) byte = code;
    else if (code === 0x2013) byte = 0x96;
    else if (code === 0x2014) byte = 0x97;
    else if (code === 0x2022) byte = 0x95;
    else if (code === 0x2018 || code === 0x2019) byte = 0x27;
    else if (code === 0x201c || code === 0x201d) byte = 0x22;
    else if (code === 0x2026) byte = 0x85;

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

function wrapLine(text: string, maxChars: number): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += ` ${w}`;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * Gera PDF 1.4 multipágina local (WinAnsi pt-BR, zero servidor externo, zero link público)
 * com filtros ativos, médias diárias, detalhamento por categoria e histórico filtrado.
 */
export function buildReportPdfBytes(input: ReportExportInput): Uint8Array {
  const { report, comparison } = input;
  const generatedAt = input.generatedAt ?? new Date();
  const generatedLabel = formatDateTimeBR(
    generatedAt.toISOString(),
    report.timeZone,
  );

  const pageWidth = 595;
  const pageHeight = 842;
  const marginX = 42;
  const topY = pageHeight - 44;
  const bottomY = 58;

  const pages: string[][] = [];
  let ops: string[] = [];
  let y = topY;

  const startPage = (first: boolean) => {
    if (ops.length > 0) pages.push(ops);
    ops = [];
    y = topY;
    if (first) {
      ops.push(
        `0.486 0.227 0.929 rg 0 ${pageHeight - 10} ${pageWidth} 10 re f`,
      );
      ops.push("0.090 0.145 0.329 rg");
      ops.push(
        `BT /F2 15 Tf ${marginX} ${y} Td ${encodeWinAnsiPdfText(`BabyCare — Relatório de Rotina (${input.babyName})`)} Tj ET`,
      );
      y -= 18;
      ops.push("0.392 0.455 0.545 rg");
      ops.push(
        `BT /F1 9 Tf ${marginX} ${y} Td ${encodeWinAnsiPdfText(`Família: ${input.familyName}  ·  Período: ${report.startDateBr} até ${report.endDateBr} (${report.calendarDaysCount} dia(s))  ·  Gerado em ${generatedLabel}`)} Tj ET`,
      );
      y -= 16;
    } else {
      ops.push("0.392 0.455 0.545 rg");
      ops.push(
        `BT /F1 8.5 Tf ${marginX} ${y} Td ${encodeWinAnsiPdfText(`BabyCare · Relatório de Rotina — ${input.babyName} (continuação)`)} Tj ET`,
      );
      y -= 18;
    }
  };

  const ensure = (h: number) => {
    if (y - h < bottomY) startPage(false);
  };

  const writeLine = (
    text: string,
    opts?: { bold?: boolean; size?: number; color?: string; indent?: number },
  ) => {
    const size = opts?.size ?? 9;
    const lh = Math.round(size * 1.45);
    ensure(lh + 2);
    ops.push(`${opts?.color ?? "0.090 0.145 0.329"} rg`);
    ops.push(
      `BT ${opts?.bold ? "/F2" : "/F1"} ${size} Tf ${marginX + (opts?.indent ?? 0)} ${y} Td ${encodeWinAnsiPdfText(text)} Tj ET`,
    );
    y -= lh;
  };

  const writeHeading = (title: string) => {
    ensure(28);
    y -= 6;
    ops.push(
      `0.953 0.933 1.000 rg ${marginX} ${y - 4} ${pageWidth - marginX * 2} 18 re f`,
    );
    ops.push("0.427 0.157 0.851 rg");
    ops.push(
      `BT /F2 10 Tf ${marginX + 8} ${y + 1} Td ${encodeWinAnsiPdfText(title)} Tj ET`,
    );
    y -= 20;
  };

  startPage(true);

  writeHeading("1. Resumo e Médias por Dia");
  writeLine(
    `Total filtrado: ${report.totalEvents} registro(s) (${report.totalEventsPerDay.toFixed(1).replace(".", ",")}/dia)  ·  ${report.daysWithAnyRecord} dia(s) com registro / ${report.daysWithoutAnyRecord} sem registro.`,
    { bold: true },
  );
  for (const row of report.categoryTotals) {
    writeLine(
      `${row.label}: ${row.count} registro(s) — média ${row.dailyAverage.toFixed(1).replace(".", ",")}/dia (${row.daysWithRecords} dia(s) com registro)`,
      { indent: 8 },
    );
  }

  writeHeading("2. Detalhamento por Macrocategoria");
  if (report.selectedCategories.includes("sleep")) {
    writeLine(
      `Sono: ${report.sleep.totalAllocatedSeconds > 0 ? formatDurationPtBr(report.sleep.totalAllocatedSeconds) : "0min"} alocados (${report.sleep.avgHoursPerDay.toFixed(1).replace(".", ",")} h/dia) · ${report.sleep.completedSessionsCount} sessões (${report.sleep.napCount} sonecas, ${report.sleep.nightCount} noturnos).`,
      { indent: 6 },
    );
  }
  if (report.selectedCategories.includes("feeding")) {
    writeLine(
      `Alimentação: ${report.feeding.totalEvents} reg. · Fórmula: ${report.feeding.bottleFormula.totalMl} ml (${report.feeding.bottleFormula.avgMlPerDay.toFixed(0)} ml/dia) · Leite materno mamadeira: ${report.feeding.bottleBreastmilk.totalMl} ml · Peito: ${report.feeding.breast.count} sessões · Sólidos/frutas: ${report.feeding.solidsAndFruits.count} · Água: ${report.feeding.water.totalMl} ml.`,
      { indent: 6 },
    );
  }
  if (report.selectedCategories.includes("diaper")) {
    writeLine(
      `Fraldas: ${report.diaper.totalChanges} trocas (${report.diaper.totalPerDay.toFixed(1).replace(".", ",")}/dia) · Cocô: ${report.diaper.dirtyCount} (${report.diaper.dirtyPerDay.toFixed(1).replace(".", ",")}/dia) · Xixi: ${report.diaper.wetCount} (${report.diaper.wetPerDay.toFixed(1).replace(".", ",")}/dia) · Xixi+Cocô: ${report.diaper.bothCount} · Fralda seca explícita: ${report.diaper.dryChangeCount}.`,
      { indent: 6 },
    );
  }
  if (report.selectedCategories.includes("health_note") && report.health.temperatureSummary) {
    writeLine(
      `Temperatura (°C): ${report.health.temperatureSummary.count} leitura(s) · Mín. ${report.health.temperatureSummary.minCelsius.toFixed(1).replace(".", ",")} °C · Máx. ${report.health.temperatureSummary.maxCelsius.toFixed(1).replace(".", ",")} °C (sem diagnóstico clínico).`,
      { indent: 6 },
    );
  }

  if (comparison) {
    writeHeading("3. Comparativo com Período Anterior Equivalente");
    writeLine(
      `Atual (${comparison.currentRangeLabel}): ${comparison.totalEvents.current} reg. vs Anterior (${comparison.previousRangeLabel}): ${comparison.totalEvents.previous} reg.`,
      { indent: 6 },
    );
  }

  writeHeading(
    `${comparison ? "4" : "3"}. Histórico Detalhado (${report.filteredEvents.length} registro(s))`,
  );
  for (const ev of report.filteredEvents.slice(0, 180)) {
    const desc = describeReportEventTypeAndValue(ev);
    const line = `${formatDateTimeBR(ev.occurred_at, report.timeZone)} · ${REPORT_CATEGORY_LABELS_PT_BR[ev.event_type]} · ${desc.typeLabel} (${desc.valueLabel}) · ${ev.author_name}${ev.notes ? ` — ${ev.notes}` : ""}`;
    for (const wrapped of wrapLine(line, 95)) {
      writeLine(wrapped, { size: 8.2, color: "0.278 0.333 0.412" });
    }
  }
  if (report.filteredEvents.length > 180) {
    writeLine(
      `... demais registros disponíveis na exportação CSV completa (${report.filteredEvents.length} no total).`,
      { size: 8, color: "0.392 0.455 0.545" },
    );
  }

  y -= 8;
  writeLine(
    "Nota informativa: relatório privado gerado localmente (LGPD) exclusivamente com registros da família, sem interpretação clínica.",
    { size: 8, color: "0.392 0.455 0.545" },
  );

  pages.push(ops);
  const totalPages = pages.length;
  for (let p = 0; p < totalPages; p += 1) {
    pages[p]!.push("0.392 0.455 0.545 rg");
    pages[p]!.push(
      `BT /F1 8 Tf ${marginX} 28 Td ${encodeWinAnsiPdfText(`BabyCare · Relatório Privado (LGPD) — Página ${p + 1} de ${totalPages}`)} Tj ET`,
    );
  }

  const objects: string[] = [];
  const pageObjNums: number[] = [];
  for (let i = 0; i < totalPages; i += 1) pageObjNums.push(5 + i * 2);

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${totalPages} >>\nendobj\n`,
  );
  objects.push(
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
  );
  objects.push(
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
  );

  for (let i = 0; i < totalPages; i += 1) {
    const stream = pages[i]!.join("\n") + "\n";
    objects.push(
      `${5 + i * 2} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${6 + i * 2} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}endstream\nendobj\n`,
    );
  }

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let offset = 0;
  const header = encoder.encode("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  chunks.push(header);
  offset += header.length;

  for (const obj of objects) {
    offsets.push(offset);
    const bytes = encoder.encode(obj);
    chunks.push(bytes);
    offset += bytes.length;
  }

  const xrefOffset = offset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]!).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(encoder.encode(xref));

  const out = new Uint8Array(chunks.reduce((acc, c) => acc + c.length, 0));
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}
