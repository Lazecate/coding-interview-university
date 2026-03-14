import type { FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import { createWriteStream, mkdirSync, existsSync, readdirSync, statSync, realpathSync } from 'fs';
import { join, basename, resolve } from 'path';
import { pipeline } from 'stream/promises';

const UPLOAD_DIR = join(process.cwd(), 'uploads');
const ALLOWED_BROWSE_ROOT = process.env.FILE_BROWSE_ROOT || process.env.HOME || '/';

function isPathAllowed(targetPath: string, allowedRoot: string): boolean {
  try {
    const resolved = realpathSync(resolve(targetPath));
    const root = realpathSync(resolve(allowedRoot));
    return resolved.startsWith(root);
  } catch {
    return false;
  }
}

if (!existsSync(UPLOAD_DIR)) {
  mkdirSync(UPLOAD_DIR, { recursive: true });
}

export async function fileRoutes(app: FastifyInstance) {
  await app.register(multipart, {
    limits: {
      fileSize: 100 * 1024 * 1024, // 100MB
    },
  });

  app.post('/api/files/upload', async (request, reply) => {
    const parts = request.parts();
    const uploadedFiles: Array<{
      id: string;
      filename: string;
      path: string;
      size: number;
      mimeType: string;
    }> = [];

    for await (const part of parts) {
      if (part.type === 'file') {
        const filename = `${Date.now()}-${part.filename}`;
        const filepath = join(UPLOAD_DIR, filename);
        
        await pipeline(
          part.file,
          createWriteStream(filepath)
        );

        const stats = statSync(filepath);
        
        uploadedFiles.push({
          id: Buffer.from(filepath).toString('base64'),
          filename: part.filename,
          path: filepath,
          size: stats.size,
          mimeType: part.mimetype,
        });
      }
    }

    return reply.send({ files: uploadedFiles });
  });

  app.get('/api/files', async (request, reply) => {
    const query = request.query as { dir?: string };
    const dir = query.dir || UPLOAD_DIR;

    if (!isPathAllowed(dir, UPLOAD_DIR)) {
      return reply.code(403).send({ error: 'Access denied' });
    }

    try {
      const files = readdirSync(dir).map(filename => {
        const filepath = join(dir, filename);
        const stats = statSync(filepath);
        return {
          id: Buffer.from(filepath).toString('base64'),
          filename,
          path: filepath,
          size: stats.size,
          isDirectory: stats.isDirectory(),
          modifiedAt: stats.mtime,
        };
      });

      return reply.send({ files, currentDir: dir });
    } catch (error) {
      const msg = process.env.NODE_ENV === 'production' ? 'Failed to list files' : (error as Error).message;
      return reply.code(400).send({ error: msg });
    }
  });

  app.get('/api/files/browse', async (request, reply) => {
    const query = request.query as { path?: string };
    const browsePath = query.path || ALLOWED_BROWSE_ROOT;

    if (!isPathAllowed(browsePath, ALLOWED_BROWSE_ROOT)) {
      return reply.code(403).send({ error: 'Access denied: path outside allowed directory' });
    }

    try {
      const files = readdirSync(browsePath).map(filename => {
        const filepath = join(browsePath, filename);
        try {
          const stats = statSync(filepath);
          return {
            id: Buffer.from(filepath).toString('base64'),
            filename,
            path: filepath,
            size: stats.size,
            isDirectory: stats.isDirectory(),
            modifiedAt: stats.mtime,
          };
        } catch {
          return null;
        }
      }).filter(Boolean);

      return reply.send({ 
        files, 
        currentPath: browsePath,
        parentPath: browsePath !== '/' ? join(browsePath, '..') : null,
      });
    } catch (error) {
      const msg = process.env.NODE_ENV === 'production' ? 'Failed to browse directory' : (error as Error).message;
      return reply.code(400).send({ error: msg });
    }
  });

  app.post('/api/files/select', async (request, reply) => {
    const body = request.body as { path: string };

    if (!body.path) {
      return reply.code(400).send({ error: 'Path is required' });
    }

    if (!isPathAllowed(body.path, ALLOWED_BROWSE_ROOT)) {
      return reply.code(403).send({ error: 'Access denied: path outside allowed directory' });
    }

    try {
      const stats = statSync(body.path);
      return reply.send({
        id: Buffer.from(body.path).toString('base64'),
        filename: basename(body.path),
        path: body.path,
        size: stats.size,
        isDirectory: stats.isDirectory(),
        modifiedAt: stats.mtime,
      });
    } catch (error) {
      const msg = process.env.NODE_ENV === 'production' ? 'Failed to access file' : (error as Error).message;
      return reply.code(400).send({ error: msg });
    }
  });
}
