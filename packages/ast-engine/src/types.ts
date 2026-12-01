export type RuleCode =
  | 'REMOVED_EXPORT'
  | 'REMOVED_SUBPATH_EXPORT'
  | 'ROOT_TYPES_RESOLUTION_BREAK'
  | 'PARAM_REQUIRED'
  | 'PARAM_TYPE_NARROWED'
  | 'RETURN_TYPE_WIDENED'
  | 'OVERLOAD_REMOVED'
  | 'NEW_REQUIRED_INPUT_PROP'
  | 'ENUM_MEMBER_REMOVED'
  | 'TYPE_PARAM_REQUIRED'
  | 'TYPE_INCOMPATIBLE'
  | 'ENGINES_NODE_BUMP'
  | 'PEER_DEP_MAJOR_BUMP'
  | 'ADDED_EXPORT_IN_PATCH'
  | 'UNVERIFIED_COMPLEX_GENERIC';

export type FindingCategory =
  | 'TYPE_BREAK'
  | 'MANIFEST_BREAK'
  | 'RUNTIME_SHIFT'
  | 'PATCH_INFO'
  | 'UNVERIFIED';

export type FindingSeverity = 'HIGH' | 'MEDIUM' | 'INFO';
export type FindingConfidence = 'HIGH' | 'MEDIUM' | 'HEURISTIC';
export type RequiredBump = 'MAJOR' | 'MINOR' | 'PATCH';

export interface DiffFinding {
  entrypoint: string;
  symbolName: string;
  symbolKind: string;
  ruleCode: RuleCode;
  category: FindingCategory;
  severity: FindingSeverity;
  confidence: FindingConfidence;
  requiredBump: RequiredBump;
  beforeSignature?: string;
  afterSignature?: string;
  explanation: string;
  reproSnippet?: string;
}
