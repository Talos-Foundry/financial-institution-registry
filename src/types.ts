export type CountryCode = "PH" | "US" | "GB";

export type InstitutionType = "bank" | "credit_union" | "wallet" | "card_issuer";

export type InstitutionStatus = "active" | "inactive" | "merged";

export type RightsStatus = "approved" | "permission_required" | "generic_only";

export type ImageMimeType = "image/png" | "image/webp" | "image/jpeg";

export type FallbackIcon = "cash" | "bank" | "wallet" | "card";

export type PresetType = "cash" | "bank" | "ewallet" | "credit_card";

export type InstitutionLogo = {
  sourcePath: string;
  outputPath: string;
  sha256: string;
  mimeType: ImageMimeType;
  byteLength: number;
  width: number;
  height: number;
  sourceUrl: string;
  rightsStatus: RightsStatus;
  rightsNote: string;
};

export type InstitutionV1 = {
  schemaVersion: 1;
  id: string;
  countryCode: CountryCode;
  institutionType: InstitutionType;
  legalName: string;
  displayName: string;
  aliases: string[];
  regulatorIds: Array<{ authority: string; id: string }>;
  website: string;
  status: InstitutionStatus;
  successorId: string | null;
  logo: InstitutionLogo | null;
  sourceUrls: string[];
  lastVerifiedAt: string;
};

export type CountryPackV1 = {
  schemaVersion: 1;
  packVersion: string;
  generatedAt: string;
  countryCode: CountryCode;
  locale: "en-PH" | "en-US" | "en-GB";
  currency: {
    code: "PHP" | "USD" | "GBP";
    symbol: "₱" | "$" | "£";
    minorUnitDigits: 2;
  };
  defaultTimezone: "Asia/Manila" | "America/New_York" | "Europe/London";
  accountPresets: Array<{
    slug: string;
    type: PresetType;
    name: string;
    institutionId: string | null;
    brandId: string | null;
    fallbackIcon: FallbackIcon;
    asset: {
      path: string;
      sha256: string;
      mimeType: ImageMimeType;
      byteLength: number;
    } | null;
  }>;
};

/** A source record paired with the file it was loaded from, for error messages. */
export type LoadedRecord = {
  filePath: string;
  relativePath: string;
  record: InstitutionV1;
};

export type PresetState = "ready" | "pending_verification";

export type PresetConfigEntry = {
  slug: string;
  type: PresetType;
  name: string;
  institutionId: string | null;
  fallbackIcon: FallbackIcon;
  generic: boolean;
  state: PresetState;
};

export type CountryMeta = {
  name: string;
  locale: CountryPackV1["locale"];
  currency: CountryPackV1["currency"];
  defaultTimezone: CountryPackV1["defaultTimezone"];
};

export type Authority = {
  code: string;
  name: string;
  covers: InstitutionType[];
  registerUrl: string;
  idPattern?: string;
  note?: string;
};

export type Policy = {
  schemaVersion: 1;
  freshness: { hardFailDays: number; advisoryWarnDays: number };
  assets: {
    maxByteLength: number;
    maxDimension: number;
    minDimension: number;
    allowedMimeTypes: ImageMimeType[];
  };
  packs: { packVersion: string; generatedAt: string };
};

export type Issue = {
  level: "error" | "warning";
  where: string;
  message: string;
};
