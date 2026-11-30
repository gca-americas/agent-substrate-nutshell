/* Synchronized architecture animations for:
   - Step 1: GKE Cluster Foundation (substrate-gke + Control/Worker Nodes + GCS + KUBECONFIG)
   - Step 3: Agent Substrate (Clone + kubectl-ate + ate-setup deploy + Verify Pods)
   - Step 4: Demo IAM & Memory Bank (IAM/Registry + Secret Refresher + ReasoningEngine + 3 Facts)
   Every diagram uses the workshop's theme-aware CSS variables. */

import { Arrow, faint, label, mono, strong } from './parts';

type StageStatus = 'pending' | 'active' | 'done';

function statusAt(idx: number, stage: number, done: boolean): StageStatus {
  if (done || stage > idx) return 'done';
  if (stage === idx) return 'active';
  return 'pending';
}

function strokeFor(st: StageStatus): string {
  if (st === 'done') return 'var(--green)';
  if (st === 'active') return 'var(--accent)';
  return 'var(--hairline-strong)';
}

function fillFor(st: StageStatus): string {
  if (st === 'done') return 'color-mix(in srgb, var(--green) 11%, var(--card))';
  if (st === 'active') return 'color-mix(in srgb, var(--accent) 13%, var(--card))';
  return 'var(--card)';
}

function StatusDot({ x, y, status }: { x: number; y: number; status: StageStatus }) {
  const stroke = strokeFor(status);
  return (
    <g>
      <circle
        cx={x}
        cy={y}
        r="7.5"
        fill={
          status === 'done'
            ? 'color-mix(in srgb, var(--green) 22%, var(--card))'
            : status === 'active'
            ? 'color-mix(in srgb, var(--accent) 22%, var(--card))'
            : 'var(--overlay)'
        }
        stroke={stroke}
      />
      <text
        x={x}
        y={y + 3.5}
        textAnchor="middle"
        style={{
          ...mono,
          fontSize: 9,
          fontWeight: 700,
          fill:
            status === 'done'
              ? 'var(--green)'
              : status === 'active'
              ? 'var(--accent)'
              : 'var(--fg-faint)',
        }}
      >
        {status === 'done' ? '✓' : status === 'active' ? '•' : '·'}
      </text>
    </g>
  );
}

function AnimEdge({
  d,
  status,
  prefix,
}: {
  d: string;
  status: StageStatus;
  prefix: string;
}) {
  const stroke = strokeFor(status);
  const marker =
    status === 'done'
      ? `url(#${prefix}-done)`
      : status === 'active'
      ? `url(#${prefix}-act)`
      : `url(#${prefix}-pend)`;
  return (
    <path
      d={d}
      fill="none"
      stroke={stroke}
      strokeWidth={status === 'pending' ? 1.1 : 1.6}
      strokeDasharray={status === 'pending' ? '3 3' : undefined}
      className={status === 'active' ? 'svg-flow-line' : undefined}
      markerEnd={marker}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Step 1: Animated GKE Architecture (Control Plane + Worker Nodes + GCS)     */
/* -------------------------------------------------------------------------- */
export function GkeProvisionAnimSvg({
  stage,
  done,
  projectId = 'my-gcp-project',
  clusterName = 'substrate-demo',
  bucketName = 'snapshot-substrate-demo',
}: {
  stage: number;
  done: boolean;
  projectId?: string;
  clusterName?: string;
  bucketName?: string;
}) {
  const s0 = statusAt(0, stage, done);
  const s1 = statusAt(1, stage, done);
  const s2 = statusAt(2, stage, done);
  const s3 = statusAt(3, stage, done);

  const shortBucket =
    bucketName.length > 18 ? `${bucketName.slice(0, 16)}…` : bucketName;

  return (
    <svg
      viewBox="0 0 560 326"
      className="w-full h-auto"
      role="img"
      aria-label="Animated GKE cluster architecture showing substrate-gke bootstrap, GKE Control Plane, Worker Nodes, Cloud Storage bucket, and KUBECONFIG"
    >
      <defs>
        <Arrow id="gk-done" color="var(--green)" />
        <Arrow id="gk-act" color="var(--accent)" />
        <Arrow id="gk-pend" color="var(--hairline-strong)" />
      </defs>

      {/* Stage 0: Top bootstrap bar */}
      <g style={{ opacity: s0 === 'pending' ? 0.58 : 1 }}>
        {s0 === 'active' && (
          <rect
            x="9"
            y="7"
            width="542"
            height="42"
            rx="10"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.4"
            className="svg-active-pulse"
          />
        )}
        <rect
          x="12"
          y="10"
          width="536"
          height="36"
          rx="8"
          fill={fillFor(s0)}
          stroke={strokeFor(s0)}
        />
        <text x="24" y="32" style={strong}>
          1. ai-on-gke/substrate-gke bootstrap
        </text>
        <text x="520" y="32" textAnchor="end" style={{ ...mono, fontSize: 10 }}>
          project: {projectId}
        </text>
        <StatusDot x={534} y={28} status={s0} />
      </g>

      {/* Stage 1: Outer GKE Cluster frame */}
      <g style={{ opacity: s1 === 'pending' ? 0.52 : 1 }}>
        {s1 === 'active' && (
          <rect
            x="9"
            y="55"
            width="390"
            height="236"
            rx="14"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.5"
            className="svg-active-pulse"
          />
        )}
        <rect
          x="12"
          y="58"
          width="384"
          height="230"
          rx="12"
          fill="var(--overlay)"
          stroke={strokeFor(s1)}
          strokeWidth={s1 === 'pending' ? 1 : 1.4}
          strokeDasharray={s1 === 'pending' ? '4 3' : undefined}
        />
        <text x="24" y="78" style={strong}>
          2. GKE Cluster ({clusterName})
        </text>
        <text x="366" y="78" textAnchor="end" style={{ ...mono, fontSize: 9.5 }}>
          us-west1-c
        </text>
        <StatusDot x={382} y={74} status={s1} />

        {/* GKE Control Plane */}
        <rect
          x="22"
          y="88"
          width="364"
          height="68"
          rx="8"
          fill={fillFor(s1)}
          stroke={strokeFor(s1)}
        />
        <text x="32" y="104" style={strong}>
          GKE Control Plane
        </text>
        <text x="376" y="104" textAnchor="end" style={{ ...mono, fontSize: 9.5 }}>
          --release-channel=rapid
        </text>

        {[
          { x: 32, t: 'kube-apiserver', n: 'SPIFFE certs' },
          { x: 150, t: 'etcd', n: 'cluster state' },
          { x: 268, t: 'scheduler', n: 'node pods' },
        ].map(item => (
          <g key={item.t}>
            <rect
              x={item.x}
              y="112"
              width="108"
              height="36"
              rx="6"
              fill="var(--overlay)"
              stroke="var(--hairline-strong)"
            />
            <text x={item.x + 54} y="127" textAnchor="middle" style={{ ...strong, fontSize: 10.5 }}>
              {item.t}
            </text>
            <text x={item.x + 54} y="140" textAnchor="middle" style={{ ...faint, fontSize: 9.5 }}>
              {item.n}
            </text>
          </g>
        ))}

        {/* GKE Worker Nodes */}
        <rect
          x="22"
          y="166"
          width="364"
          height="112"
          rx="8"
          fill={fillFor(s1)}
          stroke={strokeFor(s1)}
        />
        <text x="32" y="183" style={strong}>
          Worker Nodes (e2-standard-4)
        </text>
        <text x="376" y="183" textAnchor="end" style={{ ...mono, fontSize: 9.5 }}>
          dataplane-v2
        </text>

        {[0, 1].map(idx => {
          const nx = 32 + idx * 176;
          return (
            <g key={idx}>
              <rect
                x={nx}
                y="191"
                width="168"
                height="78"
                rx="7"
                fill="var(--card)"
                stroke="var(--hairline-strong)"
              />
              <text x={nx + 10} y="207" style={{ ...strong, fontSize: 11 }}>
                Worker Node {idx + 1}
              </text>
              <text x={nx + 10} y="224" style={{ ...mono, fontSize: 9.2 }}>
                • kubelet (PodCertificate)
              </text>
              <text x={nx + 10} y="239" style={{ ...mono, fontSize: 9.2 }}>
                • Dataplane V2 (eBPF)
              </text>
              <text x={nx + 10} y="254" style={{ ...mono, fontSize: 9.2, fill: 'var(--accent)' }}>
                • gVisor (user-space)
              </text>
            </g>
          );
        })}
      </g>

      {/* Stage 3 (top-right): lab/.kubeconfig */}
      <g style={{ opacity: s3 === 'pending' ? 0.52 : 1 }}>
        {s3 === 'active' && (
          <rect
            x="419"
            y="83"
            width="132"
            height="78"
            rx="11"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.5"
            className="svg-active-pulse"
          />
        )}
        <rect
          x="422"
          y="86"
          width="126"
          height="72"
          rx="9"
          fill={fillFor(s3)}
          stroke={strokeFor(s3)}
          strokeDasharray={s3 === 'pending' ? '4 3' : undefined}
        />
        <StatusDot x={534} y={100} status={s3} />
        <text x="432" y="106" style={{ ...strong, fontSize: 11 }}>
          4. KUBECONFIG
        </text>
        <text x="432" y="124" style={{ ...mono, fontSize: 9.5 }}>
          lab/.kubeconfig
        </text>
        <text x="432" y="140" style={faint}>
          get-credentials
        </text>
      </g>
      <AnimEdge d="M420 122 L398 122" status={s3} prefix="gk" />

      {/* Stage 2 (bottom-right): Cloud Storage Snapshot Bucket */}
      <g style={{ opacity: s2 === 'pending' ? 0.52 : 1 }}>
        {s2 === 'active' && (
          <rect
            x="419"
            y="181"
            width="132"
            height="86"
            rx="11"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.5"
            className="svg-active-pulse"
          />
        )}
        <rect
          x="422"
          y="184"
          width="126"
          height="80"
          rx="9"
          fill={fillFor(s2)}
          stroke={strokeFor(s2)}
          strokeDasharray={s2 === 'pending' ? '4 3' : undefined}
        />
        <StatusDot x={534} y={198} status={s2} />
        <text x="432" y="204" style={{ ...strong, fontSize: 11 }}>
          3. Cloud Storage
        </text>
        <text x="432" y="222" style={{ ...mono, fontSize: 9.2 }}>
          gs://{shortBucket}
        </text>
        <text x="432" y="238" style={faint}>
          snapshot bucket
        </text>
        <text x="432" y="252" style={faint}>
          Workload Identity
        </text>
      </g>
      <AnimEdge d="M398 224 L420 224" status={s2} prefix="gk" />

      <text x="280" y="311" textAnchor="middle" style={label}>
        {done
          ? '✓ GKE Control Plane, Worker Nodes, Snapshot Bucket & KUBECONFIG ready'
          : 'You can switch to Step 2 (Concepts) anytime — provisioning continues in background'}
      </text>
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Step 3: Animated Agent Substrate (ate-system) Deployment                   */
/*   Stage 0: Clone agent-substrate/substrate (v1.0.0)                        */
/*   Stage 1: Install kubectl-ate CLI plugin                                  */
/*   Stage 2: ate-setup deploy ate-system -> Control/Cred/Data Planes + GCS   */
/*   Stage 3: kubectl get pods -n ate-system -> All Running                   */
/* -------------------------------------------------------------------------- */
export function SubstrateAteSystemAnimSvg({
  stage,
  done,
  bucketName = 'snapshot-substrate-demo',
}: {
  stage: number;
  done: boolean;
  bucketName?: string;
}) {
  const s0 = statusAt(0, stage, done);
  const s1 = statusAt(1, stage, done);
  const s2 = statusAt(2, stage, done);
  const s3 = statusAt(3, stage, done);

  const shortBucket =
    bucketName.length > 15 ? `${bucketName.slice(0, 13)}…` : bucketName;

  return (
    <svg
      viewBox="0 0 560 326"
      className="w-full h-auto"
      role="img"
      aria-label="Animated Agent Substrate ate-system deployment matching git clone, kubectl-ate install, ate-setup deploy ate-system, and kubectl get pods"
    >
      <defs>
        <Arrow id="sb-done" color="var(--green)" />
        <Arrow id="sb-act" color="var(--accent)" />
        <Arrow id="sb-pend" color="var(--hairline-strong)" />
      </defs>

      {/* Stage 0: Clone substrate v1.0.0 */}
      <g style={{ opacity: s0 === 'pending' ? 0.56 : 1 }}>
        {s0 === 'active' && (
          <rect
            x="9"
            y="7"
            width="542"
            height="40"
            rx="10"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.4"
            className="svg-active-pulse"
          />
        )}
        <rect
          x="12"
          y="10"
          width="536"
          height="34"
          rx="8"
          fill={fillFor(s0)}
          stroke={strokeFor(s0)}
        />
        <text x="24" y="31" style={strong}>
          1. Clone agent-substrate/substrate (v1.0.0)
        </text>
        <StatusDot x={534} y={27} status={s0} />
      </g>

      {/* Stage 1 (Left): kubectl-ate CLI */}
      <g style={{ opacity: s1 === 'pending' ? 0.52 : 1 }}>
        {s1 === 'active' && (
          <rect
            x="9"
            y="109"
            width="102"
            height="86"
            rx="10"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.4"
            className="svg-active-pulse"
          />
        )}
        <rect
          x="12"
          y="112"
          width="96"
          height="80"
          rx="8"
          fill={fillFor(s1)}
          stroke={strokeFor(s1)}
          strokeDasharray={s1 === 'pending' ? '4 3' : undefined}
        />
        <StatusDot x={94} y={126} status={s1} />
        <text x="20" y="130" style={{ ...strong, fontSize: 10.5 }}>
          2. CLI
        </text>
        <text x="60" y="154" textAnchor="middle" style={{ ...mono, fontSize: 9.8 }}>
          kubectl-ate
        </text>
        <text x="60" y="170" textAnchor="middle" style={faint}>
          go install
        </text>
      </g>
      <AnimEdge d="M110 152 L124 152" status={s1} prefix="sb" />

      {/* Stage 2 (Center + Right): ate-setup deploy ate-system + Cloud Storage */}
      <g style={{ opacity: s2 === 'pending' ? 0.52 : 1 }}>
        {s2 === 'active' && (
          <rect
            x="123"
            y="53"
            width="312"
            height="196"
            rx="13"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.5"
            className="svg-active-pulse"
          />
        )}
        <rect
          x="126"
          y="56"
          width="306"
          height="190"
          rx="11"
          fill="var(--overlay)"
          stroke={strokeFor(s2)}
          strokeDasharray={s2 === 'pending' ? '4 3' : undefined}
        />
        <text x="138" y="75" style={strong}>
          3. GKE · namespace: ate-system
        </text>
        <StatusDot x={418} y={71} status={s2} />

        {/* Control Plane */}
        <rect x="135" y="84" width="90" height="152" rx="7" fill={fillFor(s2)} stroke={strokeFor(s2)} />
        <text x="180" y="100" textAnchor="middle" style={{ ...strong, fontSize: 10 }}>
          Control Plane
        </text>
        <rect x="141" y="110" width="78" height="48" rx="6" fill="var(--card)" stroke="var(--hairline-strong)" />
        <text x="180" y="131" textAnchor="middle" style={{ ...strong, fontSize: 9.5 }}>
          ate-api-server
        </text>
        <text x="180" y="146" textAnchor="middle" style={{ ...faint, fontSize: 8.8 }}>
          Actor API
        </text>
        <rect x="141" y="168" width="78" height="48" rx="6" fill="var(--card)" stroke="var(--hairline-strong)" />
        <text x="180" y="189" textAnchor="middle" style={{ ...strong, fontSize: 9.5 }}>
          postgres-0
        </text>
        <text x="180" y="204" textAnchor="middle" style={{ ...faint, fontSize: 8.8 }}>
          Actor DB
        </text>

        {/* Cred Plane */}
        <rect x="233" y="84" width="90" height="152" rx="7" fill={fillFor(s2)} stroke={strokeFor(s2)} />
        <text x="278" y="100" textAnchor="middle" style={{ ...strong, fontSize: 10 }}>
          Cred Plane
        </text>
        <rect x="239" y="176" width="78" height="48" rx="6" fill="var(--card)" stroke="var(--hairline-strong)" />
        <text x="278" y="197" textAnchor="middle" style={{ ...strong, fontSize: 9.5 }}>
          k8s-cred
        </text>
        <text x="278" y="212" textAnchor="middle" style={{ ...faint, fontSize: 8.8 }}>
          K8s Secrets
        </text>

        {/* Data Plane */}
        <rect x="331" y="84" width="92" height="152" rx="7" fill={fillFor(s2)} stroke={strokeFor(s2)} />
        <text x="377" y="100" textAnchor="middle" style={{ ...strong, fontSize: 10 }}>
          Data Plane
        </text>
        {[
          { y: 108, t: 'atelet' },
          { y: 148, t: 'atenet-router' },
          { y: 188, t: 'atenet-egress' },
        ].map(p => (
          <g key={p.t}>
            <rect x="337" y={p.y} width="80" height="32" rx="5" fill="var(--card)" stroke="var(--hairline-strong)" />
            <text x="377" y={p.y + 20} textAnchor="middle" style={{ ...strong, fontSize: 9.2 }}>
              {p.t}
            </text>
          </g>
        ))}

        {/* Cloud Storage */}
        <rect
          x="450"
          y="96"
          width="98"
          height="68"
          rx="8"
          fill={fillFor(s2)}
          stroke={strokeFor(s2)}
        />
        <text x="499" y="118" textAnchor="middle" style={{ ...strong, fontSize: 10.5 }}>
          Cloud Storage
        </text>
        <text x="499" y="135" textAnchor="middle" style={{ ...mono, fontSize: 8.8 }}>
          gs://{shortBucket}
        </text>
        <text x="499" y="150" textAnchor="middle" style={{ ...faint, fontSize: 9 }}>
          snapshots
        </text>
      </g>
      <AnimEdge d="M419 124 L448 124" status={s2} prefix="sb" />

      {/* Stage 3: Bottom kubectl get pods verification bar */}
      <g style={{ opacity: s3 === 'pending' ? 0.56 : 1 }}>
        {s3 === 'active' && (
          <rect
            x="9"
            y="255"
            width="542"
            height="40"
            rx="10"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.4"
            className="svg-active-pulse"
          />
        )}
        <rect
          x="12"
          y="258"
          width="536"
          height="34"
          rx="8"
          fill={fillFor(s3)}
          stroke={strokeFor(s3)}
        />
        <text x="24" y="279" style={strong}>
          4. kubectl get pods -n ate-system — Control, Data & Cred pods Running
        </text>
        <StatusDot x={534} y={275} status={s3} />
      </g>

      <text x="280" y="313" textAnchor="middle" style={label}>
        {done
          ? '✓ ate-system control plane, data plane & credential provider running'
          : 'Deploys Actor API, node snapshot daemons, and credential provider'}
      </text>
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Step 4: Animated Demo IAM, Secret Refresher & Gemini Platform Memory Bank  */
/*   Stage 0: demo-gemini-sa Workload Identity + Artifact Registry            */
/*   Stage 1: atespace/agent-demo + 0-credential-provider.yaml Secret         */
/*   Stage 2: ReasoningEngine substrate-demo-memory-bank (us-central1)        */
/*   Stage 3: Seed Alice's 3 Acme FinTech Memories                            */
/* -------------------------------------------------------------------------- */
export function MemoryBankProvisionAnimSvg({
  stage,
  done,
  engineId = 'substrate-demo-memory-bank',
}: {
  stage: number;
  done: boolean;
  engineId?: string;
}) {
  const s0 = statusAt(0, stage, done);
  const s1 = statusAt(1, stage, done);
  const s2 = statusAt(2, stage, done);
  const s3 = statusAt(3, stage, done);

  return (
    <svg
      viewBox="0 0 560 326"
      className="w-full h-auto"
      role="img"
      aria-label="Animated setup of demo-gemini-sa Workload Identity, 0-credential-provider.yaml Secret refresher, and Gemini Platform Memory Bank with Alice's 3 facts"
    >
      <defs>
        <Arrow id="mb-done" color="var(--green)" />
        <Arrow id="mb-act" color="var(--accent)" />
        <Arrow id="mb-pend" color="var(--hairline-strong)" />
      </defs>

      {/* Top Row: Stage 0 (Left) -> Stage 1 (Right) */}
      <g style={{ opacity: s0 === 'pending' ? 0.54 : 1 }}>
        {s0 === 'active' && (
          <rect
            x="9"
            y="9"
            width="256"
            height="92"
            rx="11"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.4"
            className="svg-active-pulse"
          />
        )}
        <rect
          x="12"
          y="12"
          width="250"
          height="86"
          rx="9"
          fill={fillFor(s0)}
          stroke={strokeFor(s0)}
          strokeDasharray={s0 === 'pending' ? '4 3' : undefined}
        />
        <StatusDot x={248} y={26} status={s0} />
        <text x="24" y="31" style={strong}>
          1. Cloud IAM & Registry
        </text>
        <text x="24" y="52" style={{ ...mono, fontSize: 9.6 }}>
          • demo-gemini-sa (Workload ID)
        </text>
        <text x="24" y="70" style={{ ...mono, fontSize: 9.6 }}>
          • Artifact Registry: demo-agents
        </text>
        <text x="24" y="86" style={faint}>
          SSH keypair synced
        </text>
      </g>

      <AnimEdge d="M264 55 L292 55" status={s1} prefix="mb" />

      <g style={{ opacity: s1 === 'pending' ? 0.54 : 1 }}>
        {s1 === 'active' && (
          <rect
            x="293"
            y="9"
            width="258"
            height="92"
            rx="11"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.4"
            className="svg-active-pulse"
          />
        )}
        <rect
          x="296"
          y="12"
          width="252"
          height="86"
          rx="9"
          fill={fillFor(s1)}
          stroke={strokeFor(s1)}
          strokeDasharray={s1 === 'pending' ? '4 3' : undefined}
        />
        <StatusDot x={534} y={26} status={s1} />
        <text x="308" y="31" style={strong}>
          2. GKE Secret Refresher
        </text>
        <text x="308" y="52" style={{ ...mono, fontSize: 9.6 }}>
          • atespace: agent-demo
        </text>
        <text x="308" y="70" style={{ ...mono, fontSize: 9.6 }}>
          • 0-credential-provider.yaml
        </text>
        <text x="308" y="86" style={faint}>
          Secret/gemini-platform-creds
        </text>
      </g>

      {/* Stage 2: ReasoningEngine Memory Bank */}
      <g style={{ opacity: s2 === 'pending' ? 0.54 : 1 }}>
        {s2 === 'active' && (
          <rect
            x="9"
            y="113"
            width="542"
            height="58"
            rx="11"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.4"
            className="svg-active-pulse"
          />
        )}
        <rect
          x="12"
          y="116"
          width="536"
          height="52"
          rx="9"
          fill={fillFor(s2)}
          stroke={strokeFor(s2)}
          strokeDasharray={s2 === 'pending' ? '4 3' : undefined}
        />
        <StatusDot x={534} y={132} status={s2} />
        <text x="24" y="137" style={strong}>
          3. Gemini Platform Memory Bank (us-central1)
        </text>
        <text x="24" y="155" style={{ ...mono, fontSize: 9.8 }}>
          substrate-demo-memory-bank · id: {engineId}
        </text>
      </g>

      <AnimEdge d="M280 170 L280 184" status={s3} prefix="mb" />

      {/* Stage 3: Alice's 3 Seeded Facts */}
      <g style={{ opacity: s3 === 'pending' ? 0.54 : 1 }}>
        {s3 === 'active' && (
          <rect
            x="9"
            y="183"
            width="542"
            height="112"
            rx="11"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.4"
            className="svg-active-pulse"
          />
        )}
        <rect
          x="12"
          y="186"
          width="536"
          height="106"
          rx="9"
          fill={fillFor(s3)}
          stroke={strokeFor(s3)}
          strokeDasharray={s3 === 'pending' ? '4 3' : undefined}
        />
        <StatusDot x={534} y={202} status={s3} />
        <text x="24" y="206" style={strong}>
          4. Seeded Memories (scope: user_id=&quot;alice&quot;)
        </text>
        <text x="24" y="228" style={{ ...mono, fontSize: 9.5 }}>
          ✓ Fact #1: Executive briefing + CSV comparison matrix + SVG bar chart
        </text>
        <text x="24" y="248" style={{ ...mono, fontSize: 9.5 }}>
          ✓ Fact #2: Acme FinTech prioritized zero-trust gVisor sandboxes
        </text>
        <text x="24" y="268" style={{ ...mono, fontSize: 9.5 }}>
          ✓ Fact #3: Acme FinTech runs GKE Standard with Cloud SQL in production
        </text>
      </g>

      <text x="280" y="313" textAnchor="middle" style={label}>
        {done
          ? '✓ Demo IAM, Secret refresher & Memory Bank ready'
          : 'Reuses existing Memory Bank and skips already-seeded facts'}
      </text>
    </svg>
  );
}
