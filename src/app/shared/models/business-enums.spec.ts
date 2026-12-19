import { BUSINESS_ENUMS, BusinessEnumName, STATUS_TONES, StatusEnumName, businessEnumLabelKey } from './business-enums';

const read = (dictionary: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dictionary);

describe('business enums', () => {
  for (const language of ['en', 'ar']) {
    it(`has a ${language} label for every value`, async () => {
      const response = await fetch(`/assets/i18n/${language}.json`);
      expect(response.ok).toBeTrue();
      const dictionary: unknown = await response.json();
      const missing = (Object.keys(BUSINESS_ENUMS) as BusinessEnumName[])
        .flatMap((name) => BUSINESS_ENUMS[name].map((value) => businessEnumLabelKey(name, value)))
        .filter((key) => !read(dictionary, key));
      expect(missing).toEqual([]);
    });
  }

  it('gives every status a colour', () => {
    for (const name of Object.keys(STATUS_TONES) as StatusEnumName[]) {
      expect(Object.keys(STATUS_TONES[name]).sort()).toEqual([...BUSINESS_ENUMS[name]].sort());
    }
  });
});
