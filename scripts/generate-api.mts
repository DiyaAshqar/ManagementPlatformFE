// Downloads the Basic-Auth protected Swagger documents, merges them, then runs NSwag against the local copy.
// Usage: npm run generate-api   (requires src/nswag/swagger-credentials.ts — see swagger-credentials.example.ts)
import { execSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const credentialsPath = join(root, 'src/nswag/swagger-credentials.ts');
const swaggerPath = join(root, 'src/nswag/swagger.json');

if (!existsSync(credentialsPath)) {
  console.error('Missing src/nswag/swagger-credentials.ts — copy swagger-credentials.example.ts and fill in the credentials.');
  process.exit(1);
}

const { swaggerCredentials } = await import(pathToFileURL(credentialsPath).href);
const { url, username, password } = swaggerCredentials as { url: string; username: string; password: string };
if (!username || !password) {
  console.error('Fill in username and password in src/nswag/swagger-credentials.ts.');
  process.exit(1);
}

// The backend publishes one document per module; they are merged so a single client covers all of them.
const MODULES = ['identity', 'construction', 'consultation'];

interface SwaggerDocument {
  paths: Record<string, Record<string, { tags?: string[] }>>;
  components: Record<string, Record<string, unknown>>;
  [key: string]: unknown;
}

async function download(module: string): Promise<SwaggerDocument> {
  const response = await fetch(new URL(`/swagger/${module}/swagger.json`, url), {
    headers: { Authorization: 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64') },
  });
  if (!response.ok) {
    console.error(`Failed to download the ${module} Swagger document: ${response.status} ${response.statusText}`);
    process.exit(1);
  }
  return response.json() as Promise<SwaggerDocument>;
}

/** Adds entries to the target; the same name with a different definition would silently break the client, so stop. */
function mergeInto(target: Record<string, unknown>, source: Record<string, unknown>, label: string): void {
  for (const [name, definition] of Object.entries(source)) {
    if (name in target && JSON.stringify(target[name]) !== JSON.stringify(definition)) {
      console.error(`Swagger documents disagree on ${label} "${name}"`);
      process.exit(1);
    }
    target[name] = definition;
  }
}

const documents = await Promise.all(MODULES.map(download));
const merged: SwaggerDocument = { ...documents[0], info: { title: 'All', version: 'v1' }, paths: {}, components: {} };
for (const document of documents) {
  for (const [path, operations] of Object.entries(document.paths)) {
    mergeInto((merged.paths[path] ??= {}), operations, `operation of ${path}`);
  }
  for (const [section, entries] of Object.entries(document.components)) {
    mergeInto((merged.components[section] ??= {}), entries, section);
  }
}

// Stable order (controller, then schema name) keeps the generated client's diffs small.
const tagOf = (path: string) => Object.values(merged.paths[path])[0]?.tags?.[0] ?? '';
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
merged.paths = Object.fromEntries(Object.entries(merged.paths).sort(([a], [b]) => compare(tagOf(a), tagOf(b))));
merged.components['schemas'] = Object.fromEntries(Object.entries(merged.components['schemas']).sort(([a], [b]) => compare(a, b)));

writeFileSync(swaggerPath, JSON.stringify(merged, null, 2));
console.log(`Swagger document saved to ${swaggerPath}`);

execSync('npx nswag run src/nswag/nswag.json', { cwd: root, stdio: 'inherit' });
