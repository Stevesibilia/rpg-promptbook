import { readFileSync } from 'node:fs';

// The sample of an open-world adventure for Not the End, for a project on the
// built-in «Open world Not the End» (nte-builtin-templates design decision D8).
export const acquaSale = readFileSync(new URL('../packages/format/fixtures/l-acqua-sale.md', import.meta.url), 'utf8');
