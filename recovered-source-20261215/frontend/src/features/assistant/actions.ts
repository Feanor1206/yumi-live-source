'use server';

import { z } from 'zod';
import { summarizeGuides } from './model';
import { dictionaryQuery, findCompoundMatch, findDictionaryMatches, findGuides } from './retrieval';
import { maxQuestionLength, type AssistantReply } from './types';

const input = z.object({ question: z.string().trim().min(1).max(maxQuestionLength), locale: z.enum(['vi', 'en']) });

export async function askYumi(question: unknown, locale: unknown): Promise<AssistantReply> {
  const request = input.safeParse({ question, locale });
  if (!request.success) return { status: 'invalid' };

  const { question: query, locale: language } = request.data;
  const guides = findGuides(query, language);
  const lookup = dictionaryQuery(query);

  if (lookup && (lookup.explicit || guides.length === 0)) {
    const compound = findCompoundMatch(lookup.term, language);
    if (compound) {
      return {
        status: 'compound',
        mode: 'keyword',
        match: compound,
        sources: [
          {
            id: 'compounds',
            title: language === 'vi' ? 'Đoán nghĩa từ ghép' : 'Guessing compound words',
            href: '/play/compounds',
          },
          {
            id: `apics-${compound.source}`,
            title: `APiCS ${compound.source}`,
            href: compound.sourceUrl,
            external: true,
          },
        ],
      };
    }

    try {
      const matches = await findDictionaryMatches(lookup.term);
      if (matches.length) return {
        status: 'dictionary', mode: 'keyword', matches,
        sources: [{
          id: 'dictionary',
          title: language === 'vi' ? 'Từ điển Yumi' : 'Yumi dictionary',
          href: '/dictionary?q=' + encodeURIComponent(lookup.term),
        }],
      };
      if (!guides.length) return { status: 'no-match' };
    } catch {
      if (!guides.length) return { status: 'unavailable' };
    }
  }

  if (!guides.length) return { status: 'no-match' };
  const modelAnswer = await summarizeGuides(query, language, guides);
  if (modelAnswer) return { status: 'guide', mode: 'model', ...modelAnswer };

  const { id, title, href, text } = guides[0];
  return { status: 'guide', mode: 'keyword', answer: text, sources: [{ id, title, href }] };
}
