import { describe, expect, it } from 'vitest';
import source from '../../../texts/surya-siddhanta/source.json';
import { buildBook } from '../../scripts/surya-siddhanta-parser';
import book from './suryaSiddhantaBook.json';

const chapters = Object.entries(import.meta.glob<string>('../../../texts/surya-siddhanta/chapter-*.wiki', {
  query: '?raw', import: 'default', eager: true,
})).sort(([a], [b]) => a.localeCompare(b)).map(([, text]) => text);

describe('Surya Siddhanta, the whole book', () => {
  it('is what the parser makes of the text files: 500 verses, none reviewed', () => {
    expect(buildBook(chapters, source)).toEqual(book);
    const numbers = Array.from({ length: 14 }, (_, i) => book.filter(v => v.chapter === i + 1).map(v => v.verse));
    expect(numbers.map(n => n.length)).toEqual([70, 69, 51, 26, 17, 24, 24, 21, 18, 15, 23, 90, 25, 27]);
    for (const n of numbers) expect(n).toEqual(n.map((_, i) => i + 1));
    expect(book.filter(v => v.reviewed)).toEqual([]);
  });

  it.each([
    ['2.34, both halves under one number', '2.34', {
      lines: ['रवेर्मन्दपरिध्यंशा मनवः शीतगो रदाः ।', 'युग्मान्ते विषमान्ते तु नखलिप्तोनितास्तयोः ।।'],
      numberingNote: expect.stringContaining('the second 3.34'),
      source: { url: 'https://sa.wikisource.org/w/index.php?oldid=29437', revision: 29437 },
    }],
    ['three half-lines', '13.21', {
      lines: [
        'गुरूपदेशाद्विज्ञेयं कालज्ञानं अतन्द्रितैः ।', 'तोययन्त्रकपालाद्यैर्मयूरनरवानरैः ॥',
        'ससूत्ररेणुगर्भैश्च सम्यक्कालं प्रसाधयेत् ॥',
      ],
    }],
    ['a variant reading', '2.02', {
      lines: ['तद्वातरश्मिभिर्बद्धास्तैस्सव्येतरपाणिभिः ।', 'प्राक्पश्चादपकृष्यन्ते यथासन्नं स्वदिङ्मुखम् ।।'],
      variants: [{ words: ['बद्धास्तैस्सव्येतरपाणिभिः'], note: 'C नद्धास्' }],
    }],
    ['+अ as ऽ', '1.06', {
      lines: ['न मे तेजःसहः कश्चिदाख्यातुं नास्ति मे क्षणः ।', 'मदंशः पुरुषोऽयं ते निःशेषं कथयिष्यति ॥'],
    }],
    ["no editor's numbers, even with a bracket missing", '2.25', {
      lines: ['शरार्णवहुताशैका भुजङ्गाक्षिशरेन्दवः ।', 'नवरूपमहीध्रैका गजैकाङ्कनिशाकराः ।।'],
    }],
    ['a typing error left as typed', '12.53', {
      lines: ['सर्वत्रैव महीगोले स्वस्थानं उपरि स्थितम् ।', 'मन्यन्ते खे यतो गोलस्तस्य क्वोर्धवं क्व वाधः ।।'],
    }],
  ])('has %s (%s)', (_, id, expected) => {
    expect(book.find(v => v.id === id)).toMatchObject(expected);
  });
});
