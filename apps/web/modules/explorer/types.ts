export interface ExplorerVersionItem {
  version: string;
  major: number;
  minor: number;
  patch: number;
  isZeroMajor: boolean;
  publishedAt: string | null;
  analysisStatus: string;
  manifest: {
    exportsJson: Record<string, string>;
    enginesNode: string | null;
    peerDependenciesJson: Record<string, string>;
    typesField: string | null;
  } | null;
}

export interface ExplorerDiffSummary {
  id: string;
  fromVersion: string;
  toVersion: string;
  bumpType: string;
  hasTypeBreak: boolean;
  hasManifestBreak: boolean;
  hasRuntimeShift: boolean;
  semverViolation: boolean;
  breakingCount: number;
  runtimeShiftCount: number;
  infoCount: number;
  unverifiedCount: number;
  analyzedAt: string;
}

export interface ExplorerFindingItem {
  id: string;
  entrypoint: string;
  symbolName: string;
  symbolKind: string;
  ruleCode: string;
  category: 'TYPE_BREAK' | 'MANIFEST_BREAK' | 'RUNTIME_SHIFT' | 'PATCH_INFO' | 'UNVERIFIED';
  severity: 'HIGH' | 'MEDIUM' | 'INFO';
  confidence: 'HIGH' | 'MEDIUM' | 'HEURISTIC';
  requiredBump: 'MAJOR' | 'MINOR' | 'PATCH';
  beforeSignature: string | null;
  afterSignature: string | null;
  explanation: string;
  reproSnippet: string | null;
}

export interface PackageExplorerData {
  source: 'cache' | 'registry' | 'showcase';
  package: {
    name: string;
    category: string | null;
    latestTag: string | null;
    repositoryUrl: string | null;
    isDefinitelyTyped: boolean;
    typesSiblingName: string | null;
    isVerifiedMaintainer: boolean;
  };
  score: {
    strictTransitionsCount: number;
    cleanTransitionsCount: number;
    typeBreakTransitions: number;
    manifestBreakTransitions: number;
    runtimeShiftTransitions: number;
    reliabilityScore: string | null;
    qualificationStatus: string;
  } | null;
  versions: ExplorerVersionItem[];
  diffs: ExplorerDiffSummary[];
}

export interface PairComparisonData {
  cached: boolean;
  source: 'cache' | 'registry' | 'showcase';
  package: {
    name: string;
    category: string | null;
    isDefinitelyTyped: boolean;
    repositoryUrl: string | null;
  };
  fromVersion: string;
  toVersion: string;
  isZeroMajor: boolean;
  availableVersions: string[];
  diff: ExplorerDiffSummary | null;
  findings: ExplorerFindingItem[];
  manifests: {
    from: {
      exportsJson: Record<string, string>;
      enginesNode: string | null;
      peerDependenciesJson: Record<string, string>;
      typesField: string | null;
    } | null;
    to: {
      exportsJson: Record<string, string>;
      enginesNode: string | null;
      peerDependenciesJson: Record<string, string>;
      typesField: string | null;
    } | null;
  };
}

export interface LandingRecentFinding {
  diffId: string;
  packageName: string;
  category: string | null;
  fromVersion: string;
  toVersion: string;
  bumpType: string;
  semverViolation: boolean;
  breakingCount: number;
  runtimeShiftCount: number;
  headlineRule: string;
  headlineSummary: string;
}

export interface LandingSummaryData {
  stats: {
    packagesCount: number;
    diffsCount: number;
    violationsCount: number;
  };
  recentFindings: LandingRecentFinding[];
  isShowcaseFallback: boolean;
}
