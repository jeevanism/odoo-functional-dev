export type AppView =
  | 'curriculum'
  | 'lesson'
  | 'model-map'
  | 'migration'
  | 'troubleshoot'
  | 'generators';

export type LensMode = 'functional' | 'split' | 'technical';

export type PillarId = 'pillar-1' | 'pillar-3' | 'production';

export type CodeLanguage = 'python' | 'xml' | 'csv' | 'bash' | 'sql' | 'json' | 'js';

export interface DualLensStep {
  stepNumber: number;
  title: string;
  functionalAction: string;
  functionalState: string;
  technicalMethod: string;
  technicalTables: string[];
  technicalSqlOrHook: string;
}

export interface FlowNode {
  id: string;
  label: string;
  model: string;
  table: string;
  role: string;
  keyFields: string[];
}

export interface FlowEdge {
  from: string;
  to: string;
  label: string;
  bridgeModule: string;
  hookMethod: string;
  explanation: string;
}

export interface CodeComparison {
  naiveTitle: string;
  naiveFile: string;
  naiveLanguage: CodeLanguage;
  naiveCode: string;
  naivePitfalls: string[];
  engineeredTitle: string;
  engineeredFile: string;
  engineeredLanguage: CodeLanguage;
  engineeredCode: string;
  engineeredWins: string[];
}

export interface PrDiffLine {
  lineNumber: number;
  code: string;
  kind?: 'add' | 'context';
  bug?: {
    title: string;
    impact: string;
    fix: string;
  };
}

export interface SandboxCheck {
  prompt: string;
  options: {
    id: string;
    label: string;
    codePreview: string;
    isCorrect: boolean;
    feedback: string;
  }[];
  verificationTitle: string;
  verificationFile: string;
  verificationLanguage: CodeLanguage;
  verificationCode: string;
  odooBinCommand: string;
  companionPath: string;
}

export interface Lesson {
  id: string;
  number: string;
  pillar: PillarId;
  pillarLabel: string;
  title: string;
  subtitle: string;
  apps: string[];
  readMinutes: number;
  businessTrigger: {
    scenario: string;
    stakeholder: string;
    constraint: string;
  };
  dualLensSteps: DualLensStep[];
  flowMap: {
    nodes: FlowNode[];
    edges: FlowEdge[];
  };
  codeComparison: CodeComparison;
  showOrmSimulator?: boolean;
  prChallenge?: {
    title: string;
    scenario: string;
    lines: PrDiffLine[];
  };
  sandbox: SandboxCheck;
  ocaReferences?: {
    label: string;
    repo: string;
    url: string;
    license: string;
  }[];
  keyTakeaways: string[];
}

export interface ModelMapNode {
  id: string;
  model: string;
  label: string;
  module: string;
  table: string;
  flow: 'o2c' | 'p2p' | 'accounting' | 'pos';
  x: number;
  y: number;
  description: string;
  v20Notes: string;
  keyFields: { name: string; type: string; note: string }[];
  lessonId: string;
}

export interface ModelMapEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  flow: 'o2c' | 'p2p' | 'accounting' | 'pos';
  bridgeModule: string;
  method: string;
  summary: string;
  codeSnippet: string;
  lessonId: string;
}

export interface MigrationItem {
  id: string;
  category: string;
  legacyTitle: string;
  v20Title: string;
  impactLevel: 'Breaking' | 'Deprecation' | 'Architecture Shift';
  summary: string;
  legacyFile: string;
  legacyLanguage: CodeLanguage;
  legacyCode: string;
  v20File: string;
  v20Language: CodeLanguage;
  v20Code: string;
  migrationChecklist: string[];
  verifyCommand: string;
  relatedGenerator?: 'ir-access' | 'xpath' | 'manifest';
}

export interface TroubleshootingItem {
  id: string;
  errorType: string;
  signature: string;
  category: 'ORM' | 'Security' | 'Database' | 'Views & XML' | 'Multi-Company' | 'Performance';
  frequency: 'Very Common' | 'Common' | 'Production Critical' | 'Silent Bug';
  symptoms: string;
  rootCause: string;
  brokenCode: string;
  brokenLanguage: CodeLanguage;
  fixedCode: string;
  fixedLanguage: CodeLanguage;
  debugCommand: string;
  relatedLessonId: string;
}
