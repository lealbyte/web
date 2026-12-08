import type { WhoReferenceSex } from "@babycare/types";

export type WhoIndicator =
  | "weight_for_age"
  | "length_height_for_age"
  | "head_circumference_for_age";

export const WHO_STANDARDS_VERSION =
  "WHO Child Growth Standards 2006 (0–60 meses)";

export const WHO_MAX_AGE_DAYS = 1856;
export const WHO_RECUMBENT_TO_STANDING_DAY = 731;
export const WHO_HEIGHT_METHOD_ADJUSTMENT_CM = 0.7;

export const WHO_MISSING_SEX_MESSAGE =
  "Informe o sexo de referência para apresentar as curvas WHO corretamente.";

export const WHO_CLINICAL_DISCLAIMER =
  "As curvas são referências populacionais. A avaliação do crescimento deve ser feita por profissional de saúde, considerando a evolução e o contexto clínico.";

export interface WhoDatasetProvenance {
  key: string;
  indicator: WhoIndicator;
  sex: WhoReferenceSex;
  fileName: string;
  sourceUrl: string;
  retrievedAt: string;
  sha256: string;
  dayMin: number;
  dayMax: number;
  rowCount: number;
}

export const WHO_DATASET_PROVENANCE: readonly WhoDatasetProvenance[] = [
  {
    key: "wfa_girls",
    indicator: "weight_for_age",
    sex: "female",
    fileName: "wfa-girls-zscore-expanded-tables.xlsx",
    sourceUrl: "https://cdn.who.int/media/docs/default-source/child-growth/child-growth-standards/indicators/weight-for-age/expanded-tables/wfa-girls-zscore-expanded-tables.xlsx?sfvrsn=f01bc813_10",
    retrievedAt: "2026-12-08",
    sha256: "ee3ae12cb96c6c5541cdf43665c03ce6c984f877859a183a5f6104eb06a49a6e",
    dayMin: 0,
    dayMax: 1856,
    rowCount: 1857,
  },
  {
    key: "wfa_boys",
    indicator: "weight_for_age",
    sex: "male",
    fileName: "wfa-boys-zscore-expanded-tables.xlsx",
    sourceUrl: "https://cdn.who.int/media/docs/default-source/child-growth/child-growth-standards/indicators/weight-for-age/expanded-tables/wfa-boys-zscore-expanded-tables.xlsx?sfvrsn=65cce121_10",
    retrievedAt: "2026-12-08",
    sha256: "b5b4748c6bfa5230e2eddafa1767629c349178b08d457f400b59422b8bfef86c",
    dayMin: 0,
    dayMax: 1856,
    rowCount: 1857,
  },
  {
    key: "lhfa_girls",
    indicator: "length_height_for_age",
    sex: "female",
    fileName: "lhfa-girls-zscore-expanded-tables.xlsx",
    sourceUrl: "https://cdn.who.int/media/docs/default-source/child-growth/child-growth-standards/indicators/length-height-for-age/expandable-tables/lhfa-girls-zscore-expanded-tables.xlsx?sfvrsn=27f1e2cb_10",
    retrievedAt: "2026-12-08",
    sha256: "6aa2876319449a6b1f4d825848128902114ff53c67b92b86a0c5140846013059",
    dayMin: 0,
    dayMax: 1856,
    rowCount: 1857,
  },
  {
    key: "lhfa_boys",
    indicator: "length_height_for_age",
    sex: "male",
    fileName: "lhfa-boys-zscore-expanded-tables.xlsx",
    sourceUrl: "https://cdn.who.int/media/docs/default-source/child-growth/child-growth-standards/indicators/length-height-for-age/expandable-tables/lhfa-boys-zscore-expanded-tables.xlsx?sfvrsn=7b4a3428_12",
    retrievedAt: "2026-12-08",
    sha256: "c4b1c9029ab9751a5f0888e32f35c7c0287a16d361885cf911ecf23b3f7f6b4f",
    dayMin: 0,
    dayMax: 1856,
    rowCount: 1857,
  },
  {
    key: "hcfa_girls",
    indicator: "head_circumference_for_age",
    sex: "female",
    fileName: "hcfa-girls-zscore-expanded-tables.xlsx",
    sourceUrl: "https://cdn.who.int/media/docs/default-source/child-growth/child-growth-standards/indicators/head-circumference-for-age/expanded-tables/hcfa-girls-zscore-expanded-tables.xlsx?sfvrsn=3a34b8b0_8",
    retrievedAt: "2026-12-08",
    sha256: "8eec3770d1027ce1b3b96a7b89fd1e77070558a7791b17b4462cda8a813324a3",
    dayMin: 0,
    dayMax: 1856,
    rowCount: 1857,
  },
  {
    key: "hcfa_boys",
    indicator: "head_circumference_for_age",
    sex: "male",
    fileName: "hcfa-boys-zscore-expanded-tables.xlsx",
    sourceUrl: "https://cdn.who.int/media/docs/default-source/child-growth/child-growth-standards/indicators/head-circumference-for-age/expanded-tables/hcfa-boys-zscore-expanded-tables.xlsx?sfvrsn=2ab1bec8_8",
    retrievedAt: "2026-12-08",
    sha256: "89a657bc466e85f6c8f2e5e7f4635e969bdcf982bb71e519273e43896a1c3314",
    dayMin: 0,
    dayMax: 1856,
    rowCount: 1857,
  },
] as const;
