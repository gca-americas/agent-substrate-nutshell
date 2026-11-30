export interface SetupJobState {
  status: 'idle' | 'running' | 'done' | 'error';
  stage: number;
  started_at: number;
  finished_at: number;
  log: string;
  error: string;
}

export type DockerStepName = 'build' | 'run' | 'query' | 'query2' | 'stop';

export interface DockerStepLogs {
  build: string;
  run: string;
  query: string;
  query2?: string;
  stop: string;
}

export type EgressStepName = 'cred' | 'verify' | 'push';
export type TemplateStepName = 'workerpool' | 'actors';

export interface LabState {
  mode: 'live' | 'simulated';
  live_available: boolean;
  project_id: string;
  project_number: string;
  region: string;
  cluster_location: string;
  cluster_name: string;
  bucket_name: string;
  agent_engine_id: string;
  memory_bank_console_url?: string;
  adk_image_ref: string;
  agy_image_ref: string;
  preflight_done: boolean;
  gke_ready?: boolean;
  memory_bank_ready?: boolean;
  substrate_ready?: boolean;
  jobs?: {
    gke: SetupJobState;
    substrate: SetupJobState;
    mb: SetupJobState;
  };
  egress_verified: boolean;
  images_built: boolean;
  deployed: boolean;
  worker_pod_name: string;
  pod_owner: 'idle' | 'alice' | 'bob';
  alice_state: string;
  alice_turns: number;
  alice_snapshot_gcs: boolean;
  alice_artifacts: Record<string, number>;
  bob_state: string;
  bob_turns: number;
  bob_snapshot_gcs: boolean;
  bob_repo_files: string[];
  bob_tests_passed: boolean;
  bob_docker_tested?: boolean;
  alice_docker_tested?: boolean;
  docker_logs?: {
    bob: DockerStepLogs;
    alice: DockerStepLogs;
  };
  egress_logs?: Record<EgressStepName, string>;
  template_logs?: Record<TemplateStepName, string>;
  multiplex_logs?: Partial<Record<MultiplexAction, string>>;
  last_multiplex_action?: MultiplexAction | '';
  svg_chart: string;
  last_terminal: string;
  ssh_alice_output: string;
  ssh_bob_output: string;
}

export type MultiplexAction =
  | 'alice-turn-1'
  | 'alice-turn-2'
  | 'alice-suspend'
  | 'bob-turn-1'
  | 'bob-suspend'
  | 'alice-turn-3';

async function postJson<T>(url: string, body: unknown = {}): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data as T;
}

export const labApi = {
  async getState(): Promise<LabState> {
    const res = await fetch('/api/lab/state');
    if (!res.ok) throw new Error('Failed to load lab state');
    return res.json();
  },
  setMode(mode: 'live' | 'simulated') {
    return postJson<{ state: LabState; live_probe_detail: string }>('/api/lab/mode', { mode });
  },
  setupGke() {
    return postJson<{ state: LabState; terminal: string }>('/api/lab/setup-gke');
  },
  setupMemoryBank() {
    return postJson<{ state: LabState; memories: string[]; terminal: string }>('/api/lab/setup-memory-bank');
  },
  setupSubstrate() {
    return postJson<{ state: LabState; terminal: string }>('/api/lab/setup-substrate');
  },
  runPreflight() {
    return postJson<{ state: LabState; memories: string[]; terminal: string }>('/api/lab/preflight');
  },
  verifyEgress() {
    return postJson<{ state: LabState; terminal: string }>('/api/lab/verify-egress');
  },
  testDocker(target: 'bob' | 'alice', step: DockerStepName) {
    return postJson<{ state: LabState; terminal: string }>('/api/lab/test-docker', {
      target,
      step,
    });
  },
  egressStep(step: EgressStepName) {
    return postJson<{ state: LabState; terminal: string }>('/api/lab/egress-step', {
      step,
    });
  },
  templateStep(step: TemplateStepName) {
    return postJson<{ state: LabState; terminal: string }>('/api/lab/template-step', {
      step,
    });
  },
  buildImages(target: 'both' | 'adk' | 'agy' = 'both') {
    return postJson<{ state: LabState; terminal: string }>('/api/lab/build-images', { target });
  },
  deploy() {
    return postJson<{ state: LabState; terminal: string }>('/api/lab/deploy');
  },
  multiplex(action: MultiplexAction) {
    return postJson<{ state: LabState; terminal: string }>('/api/lab/multiplex', { action });
  },
  ssh(target: 'alice' | 'bob') {
    return postJson<{ state: LabState; terminal: string }>('/api/lab/ssh', { target });
  },
};
