import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  Folder,
  FolderOpen,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CodeEditor } from './CodeEditor';

interface FileNode {
  name: string;
  path: string;
  editableBadge?: string;
}

interface FolderNode {
  name: string;
  path: string;
  folders?: FolderNode[];
  files?: FileNode[];
}

const ALICE_FOLDER: FolderNode = {
  name: 'adk-researcher',
  path: 'lab/agents/adk-researcher',
  files: [
    { name: 'Dockerfile', path: 'lab/agents/adk-researcher/Dockerfile' },
    { name: 'app.py', path: 'lab/agents/adk-researcher/app.py' },
    { name: 'requirements.txt', path: 'lab/agents/adk-researcher/requirements.txt' },
    { name: 'entrypoint.py', path: 'lab/agents/adk-researcher/entrypoint.py' },
    { name: 'ws_sshd.py', path: 'lab/agents/adk-researcher/ws_sshd.py' },
    { name: 'authorized_keys', path: 'lab/agents/adk-researcher/authorized_keys' },
  ],
};

const BOB_FOLDER: FolderNode = {
  name: 'antigravity-coder',
  path: 'lab/agents/antigravity-coder',
  files: [
    { name: 'Dockerfile', path: 'lab/agents/antigravity-coder/Dockerfile' },
    { name: 'server.py', path: 'lab/agents/antigravity-coder/server.py' },
    { name: 'ws_sshd.py', path: 'lab/agents/antigravity-coder/ws_sshd.py' },
    { name: 'authorized_keys', path: 'lab/agents/antigravity-coder/authorized_keys' },
  ],
};

const EGRESS_FOLDER: FolderNode = {
  name: 'lab',
  path: 'lab',
  folders: [
    {
      name: 'agents/adk-researcher',
      path: 'lab/agents/adk-researcher',
      files: [
        { name: 'entrypoint.py', path: 'lab/agents/adk-researcher/entrypoint.py' },
      ],
    },
  ],
  files: [
    { name: '4-gemini-egress-policy.yaml', path: 'lab/4-gemini-egress-policy.yaml' },
    { name: '0-credential-provider.yaml', path: 'lab/0-credential-provider.yaml' },
  ],
};

const TEMPLATES_FOLDER: FolderNode = {
  name: 'lab',
  path: 'lab',
  files: [
    { name: '1-workerpool.yaml', path: 'lab/1-workerpool.yaml' },
    { name: '2-adk-research-template.yaml', path: 'lab/2-adk-research-template.yaml' },
    { name: '3-antigravity-template.yaml', path: 'lab/3-antigravity-template.yaml' },
  ],
};

const LAB_TREE: FolderNode = {
  name: 'lab',
  path: 'lab',
  folders: [
    {
      name: 'agents',
      path: 'lab/agents',
      folders: [ALICE_FOLDER, BOB_FOLDER],
    },
  ],
  files: [
    { name: '0-credential-provider.yaml', path: 'lab/0-credential-provider.yaml' },
    { name: '1-workerpool.yaml', path: 'lab/1-workerpool.yaml' },
    { name: '2-adk-research-template.yaml', path: 'lab/2-adk-research-template.yaml' },
    { name: '3-antigravity-template.yaml', path: 'lab/3-antigravity-template.yaml' },
    { name: '4-gemini-egress-policy.yaml', path: 'lab/4-gemini-egress-policy.yaml' },
    { name: 'ssh_config', path: 'lab/ssh_config' },
    { name: 'ws_ssh_proxy.py', path: 'lab/ws_ssh_proxy.py' },
  ],
};

function TreeFolder({
  node,
  depth,
  selectedFile,
  onSelectFile,
  openMap,
  onToggleFolder,
}: {
  node: FolderNode;
  depth: number;
  selectedFile: string;
  onSelectFile: (p: string) => void;
  openMap: Record<string, boolean>;
  onToggleFolder: (p: string) => void;
}) {
  const isOpen = openMap[node.path] ?? true;

  return (
    <div>
      <button
        type="button"
        onClick={() => onToggleFolder(node.path)}
        className="w-full flex items-center gap-1.5 rounded-md py-1 pr-2 text-left text-xs font-mono text-fg hover:bg-overlay cursor-pointer"
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
      >
        {isOpen ? (
          <ChevronDown className="w-3.5 h-3.5 shrink-0 text-fg-muted" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 shrink-0 text-fg-muted" />
        )}
        {isOpen ? (
          <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
        ) : (
          <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
        )}
        <span className="font-semibold truncate">{node.name}/</span>
      </button>

      {isOpen && (
        <div>
          {node.folders?.map(sub => (
            <TreeFolder
              key={sub.path}
              node={sub}
              depth={depth + 1}
              selectedFile={selectedFile}
              onSelectFile={onSelectFile}
              openMap={openMap}
              onToggleFolder={onToggleFolder}
            />
          ))}
          {node.files?.map(f => {
            const active = selectedFile === f.path;
            return (
              <button
                key={f.path}
                type="button"
                onClick={() => onSelectFile(f.path)}
                className={`w-full flex items-center justify-between gap-1.5 rounded-md py-1.5 pr-2 text-left text-[11.5px] font-mono transition-colors cursor-pointer ${
                  active ? 'font-semibold text-fg' : 'text-fg-muted hover:text-fg hover:bg-overlay'
                }`}
                style={{
                  paddingLeft: `${(depth + 1) * 12 + 16}px`,
                  background: active
                    ? 'color-mix(in srgb, var(--accent) 14%, transparent)'
                    : undefined,
                }}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <FileCode2
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: active ? 'var(--accent)' : 'var(--fg-faint)' }}
                  />
                  <span className="truncate">{f.name}</span>
                </span>
                {f.editableBadge && (
                  <span
                    className="shrink-0 rounded-sm px-1 text-[9.5px]"
                    style={{
                      color: 'var(--accent)',
                      border: '1px solid var(--hairline)',
                    }}
                  >
                    ✎ {f.editableBadge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function LabFileExplorer({
  scope = 'all',
  defaultFile,
}: {
  scope?: 'all' | 'alice' | 'bob' | 'egress' | 'templates';
  defaultFile?: string;
}) {
  const { t } = useTranslation();

  const rootNode =
    scope === 'alice'
      ? ALICE_FOLDER
      : scope === 'bob'
        ? BOB_FOLDER
        : scope === 'egress'
          ? EGRESS_FOLDER
          : scope === 'templates'
            ? TEMPLATES_FOLDER
            : LAB_TREE;
  const initialFile =
    defaultFile ||
    (scope === 'bob'
      ? 'lab/agents/antigravity-coder/Dockerfile'
      : scope === 'egress'
        ? 'lab/4-gemini-egress-policy.yaml'
        : scope === 'templates'
          ? 'lab/1-workerpool.yaml'
          : 'lab/agents/adk-researcher/Dockerfile');

  const [selectedFile, setSelectedFile] = useState(initialFile);
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({
    lab: true,
    'lab/agents': true,
    'lab/agents/adk-researcher': true,
    'lab/agents/antigravity-coder': true,
  });

  const handleToggleFolder = (path: string) => {
    setOpenMap(prev => ({ ...prev, [path]: !(prev[path] ?? true) }));
  };

  return (
    <div
      className="my-4 lg:-mx-14 xl:-mx-20 rounded-xl border overflow-hidden"
      style={{ borderColor: 'var(--hairline-strong)', background: 'var(--card)' }}
    >
      <div
        className="px-4 py-2 border-b flex items-center justify-between text-xs font-mono"
        style={{ borderColor: 'var(--hairline)', background: 'var(--overlay)' }}
      >
        <span className="font-semibold text-fg">{t('workshop.step4.explorerTitle')}</span>
        <span className="text-fg-muted truncate ml-3">{selectedFile}</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[260px_1fr]">
        {/* Left: Directory Tree */}
        <div
          className="p-2.5 border-b md:border-b-0 md:border-r max-h-[480px] overflow-y-auto"
          style={{ borderColor: 'var(--hairline)', background: 'var(--color-stage)' }}
        >
          <TreeFolder
            node={rootNode}
            depth={0}
            selectedFile={selectedFile}
            onSelectFile={setSelectedFile}
            openMap={openMap}
            onToggleFolder={handleToggleFolder}
          />
        </div>

        {/* Right: Live Read-Only File Preview */}
        <div className="p-3 max-h-[480px] overflow-y-auto min-w-0">
          <CodeEditor key={selectedFile} file={selectedFile} editable={false} />
        </div>
      </div>
    </div>
  );
}
