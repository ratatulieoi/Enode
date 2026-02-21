export interface EmailIdentity {
  id: string;
  email: string;
  color: string;
}

export interface ServiceNode {
  id: string;
  name: string;
  category: ServiceCategory;
  emailIds: string[];
  source: DataSource;
  lastSeen?: string;
  riskLevel: RiskLevel;
  confidenceScore?: number;
  detectionMethods?: string[];
  firstSeen?: string;
  emailCount?: number;
  domain?: string;
}

export interface ScanResult {
  domain: string;
  confidence_score: number;
  detection_methods: string[];
  first_seen: string | null;
  last_seen: string | null;
  email_count: number;
}

export type ServiceCategory =
  | 'social'
  | 'shopping'
  | 'finance'
  | 'productivity'
  | 'entertainment'
  | 'developer'
  | 'health'
  | 'travel'
  | 'education'
  | 'news'
  | 'gaming'
  | 'other';

export type DataSource = 'email' | 'password-manager' | 'manual' | 'browser-export';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface GraphNode {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  type: 'email' | 'service';
  label: string;
  color: string;
  radius: number;
  category?: ServiceCategory;
  riskLevel?: RiskLevel;
  emailId?: string;
  pinned?: boolean;
}

export interface GraphEdge {
  source: string;
  target: string;
  color: string;
}

export type ViewMode = 'graph' | 'dashboard';
