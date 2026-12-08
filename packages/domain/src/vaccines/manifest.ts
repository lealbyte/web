import type { VaccineScheduleSource } from "@babycare/types";

export interface VaccineScheduleMetadata {
  source: VaccineScheduleSource;
  displayName: string;
  shortName: string;
  version: string;
  year: string;
  publishedAt: string;
  updatedAt: string;
  sourceUrl: string;
  technicalUrl: string;
  documentSha256: string | null;
  scopeDescription: string;
  audienceExplanation: string;
}

export const VACCINE_CLINICAL_DISCLAIMER =
  "O BabyCare organiza o histórico vacinal e compara com o calendário selecionado, mas não substitui a avaliação do pediatra ou do serviço de vacinação. Prescrições ou agendamentos nunca são marcados automaticamente como vacinas aplicadas.";

export const VACCINE_SCHEDULE_METADATA: Record<
  VaccineScheduleSource,
  VaccineScheduleMetadata
> = {
  pni: {
    source: "pni",
    displayName: "PNI — Ministério da Saúde",
    shortName: "PNI 2026",
    version: "PNI Brasil 2026 (CNV Criança 0 a <10 anos)",
    year: "2026",
    publishedAt: "2026-01-30",
    updatedAt: "2026-10-08",
    sourceUrl: "https://www.gov.br/saude/pt-br/vacinacao/calendario",
    technicalUrl:
      "https://www.gov.br/saude/pt-br/composicao/svsa/pni/calendario-tecnico/calendario-tecnico-nacional-de-vacinacao-crianca",
    documentSha256: null,
    scopeDescription: "Criança (0 a 9 anos, 11 meses e 29 dias)",
    audienceExplanation:
      "Calendário Nacional de Vacinação do SUS (rede pública gratuita). Inclui as atualizações oficiais 2026 do Ministério da Saúde.",
  },
  sbim: {
    source: "sbim",
    displayName: "SBIm",
    shortName: "SBIm 2026/2027",
    version: "SBIm Criança 2026/2027 (atualizado em 11/09/2026)",
    year: "2026/2027",
    publishedAt: "2026-09-16",
    updatedAt: "2026-09-11",
    sourceUrl: "https://sbim.org.br/calendarios-de-vacinacao",
    technicalUrl:
      "https://sbim.org.br/images/crianca-Calend-SBIm-2026-27-260911.pdf_2026-09-16.pdf",
    documentSha256:
      "ee7380d59fabad1c17d5c426ccdfce260224f5257242ec4f8c569dbf73f1ff04",
    scopeDescription: "Criança (0 a <10 anos)",
    audienceExplanation:
      "Recomendações da Sociedade Brasileira de Imunizações (sociedade científica), incluindo vacinas disponíveis em serviços privados de vacinação e opções complementares.",
  },
};
