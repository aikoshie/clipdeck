import fs from 'fs/promises';
import path from 'path';
import { VideoExtension, VideoFileEntry } from '../shared/types';

const SUPPORTED_EXTENSIONS = new Set<string>(['.mp4', '.mkv']);
const IGNORED_DIRS = new Set<string>([
  'node_modules',
  '.git',
  '$RECYCLE.BIN',
  'System Volume Information',
  '@eaDir',
  '.Trash',
  '.Trashes',
]);

const naturalCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export async function scanVideoFolder(rootDir: string): Promise<VideoFileEntry[]> {
  const results: VideoFileEntry[] = [];
  const normalizedRoot = path.resolve(rootDir);

  async function walk(currentDir: string): Promise<void> {
    let entries;
    try {
      entries = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.name.startsWith('.') || IGNORED_DIRS.has(entry.name)) {
        continue;
      }

      const fullPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!SUPPORTED_EXTENSIONS.has(ext)) continue;

        try {
          const stat = await fs.stat(fullPath);
          const relDir = path.relative(normalizedRoot, currentDir);
          results.push({
            id: fullPath,
            name: entry.name,
            path: fullPath,
            relativeFolder: relDir ? relDir.split(path.sep).join('/') : '.',
            extension: ext.slice(1) as VideoExtension,
            sizeBytes: stat.size,
            modifiedMs: stat.mtimeMs,
          });
        } catch {
          // Skip unreadable files
        }
      }
    }
  }

  await walk(normalizedRoot);

  results.sort((a, b) => {
    if (a.relativeFolder !== b.relativeFolder) {
      if (a.relativeFolder === '.') return -1;
      if (b.relativeFolder === '.') return 1;
      return naturalCollator.compare(a.relativeFolder, b.relativeFolder);
    }
    return naturalCollator.compare(a.name, b.name);
  });

  return results;
}
