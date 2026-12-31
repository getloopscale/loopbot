import type { FlowText } from './flows.js'

const morning = (time: string, timezone: string): FlowText['trigger'] => ({
  kind: 'schedule',
  schedule: { kind: 'weekdays', time },
  timezone,
})

export interface FlowTemplate {
  title: string
  /** What the owner gets from it. */
  about: string
  make: (bot: string, timezone: string) => FlowText
}

/** Flows to start from. Each one runs as it is, or after the owner says what to watch. */
export const FLOW_TEMPLATES: readonly FlowTemplate[] = [
  {
    title: 'Morning news',
    about: 'The news about your work, in five lines, every weekday at 8.',
    make: (bot, timezone) => ({
      name: 'Morning news',
      trigger: morning('08:00', timezone),
      steps: [
        {
          id: 'read',
          kind: 'ask',
          bot,
          prompt:
            'Look for the news of the last day about my work and what I follow. Give the five that matter most, one line each, with the link.',
        },
        { id: 'tell', kind: 'tell', bot },
      ],
    }),
  },
  {
    title: 'Price watch',
    about: 'Looks at a price every morning and writes to you only when it drops.',
    make: (bot, timezone) => ({
      name: 'Price watch',
      trigger: morning('09:00', timezone),
      steps: [
        {
          id: 'look',
          kind: 'ask',
          bot,
          prompt:
            'Find the price today of: (write the product and the shops here). Compare it with the last price you told me in this conversation.',
        },
        {
          id: 'dropped',
          kind: 'decide',
          question: 'Is the price lower than the last one?',
          yes: [{ id: 'tell', kind: 'tell', bot }],
          no: [],
        },
      ],
    }),
  },
  {
    title: 'Post with your OK',
    about: 'A bot writes a post, you read it, and only then it is published.',
    make: (bot) => ({
      name: 'Post with your OK',
      trigger: { kind: 'hand' },
      steps: [
        {
          id: 'write',
          kind: 'ask',
          bot,
          prompt: 'Write a short post about: (write the subject here). Give only the post.',
        },
        { id: 'ok', kind: 'approve', note: 'Read the post before it goes out.' },
        { id: 'publish', kind: 'ask', bot, prompt: 'Publish this post as it is.' },
      ],
    }),
  },
  {
    title: 'Sort what arrives',
    about: 'A form or another program sends a message, and you hear only of the urgent ones.',
    make: (bot) => ({
      name: 'Sort what arrives',
      trigger: { kind: 'link' },
      steps: [
        {
          id: 'urgent',
          kind: 'decide',
          question: 'Does this message need an answer today?',
          yes: [
            {
              id: 'draft',
              kind: 'ask',
              bot,
              prompt: 'Say in two lines what this message asks for, and draft an answer.',
            },
            { id: 'tell', kind: 'tell', bot },
          ],
          no: [],
        },
      ],
    }),
  },
]
