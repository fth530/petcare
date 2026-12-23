import * as fs from 'fs';
import * as path from 'path';

const dirs = ['screens', 'components'].map((d) => path.join(__dirname, '..', '..', d));
const files = dirs.flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.tsx')).map((f) => path.join(d, f)));

// Words on screen must come from the translations, so they follow the app language.
const patterns: [string, RegExp][] = [
  ['placeholder with words', /placeholder="[^"]*[a-z]{2,}/],
  ['label with words', /\blabel="[^"]*[a-z]{2,}/],
  ['title with words', /\btitle="[^"]*[a-z]{2,}/],
  ['accessibilityLabel with words', /accessibilityLabel="[^"]*[a-z]{2,}/],
  ['alert text', /Alert\.alert\([^)]*'[A-Z][a-z]+ [a-z]/],
];

describe('screens use translations for visible text', () => {
  it.each(files.map((f) => [path.basename(f), f]))('%s', (_name, file) => {
    const src = fs.readFileSync(file as string, 'utf8');
    const found = patterns.filter(([, re]) => re.test(src)).map(([what]) => what);
    expect(found).toEqual([]);
  });
});
