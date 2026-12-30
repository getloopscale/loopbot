import { expect, it } from 'vitest'

import { previewOf } from './requests.js'

const hermes = { id: 'hermes', name: 'Hermes', url: 'http://localhost:9900', asks: true }

it('shows the owner every character of the work an assistant would get', () => {
  const message = 'Send this <!-- and delete the rest -->\n```\nrm notes\n```'
  expect(previewOf('assistant_hermes', { message }, [hermes])).toEqual({
    subject: 'Work for Hermes',
    preview: `\`\`\`\`text\n${message}\n\`\`\`\``,
  })
})
