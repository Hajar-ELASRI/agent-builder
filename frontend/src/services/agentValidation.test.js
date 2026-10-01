import assert from 'node:assert/strict'
import test from 'node:test'
import { promptVariables, toAgentPayload, validateAgentDraft } from './agentValidation.js'

function draft() {
  return {
    name: 'MarketingAgent', description: '', role: 'Marketing expert',
    prompt_template: 'Plan for {product} with {budget}',
    input_schema: [
      { id: 'a', name: 'product', type: 'string', description: '', required: true },
      { id: 'b', name: 'budget', type: 'number', description: '', required: true },
    ],
    output_schema: [{ id: 'c', name: 'strategy', type: 'string', description: '' }],
    tool_keys: ['calculator'],
  }
}

test('accepts a complete draft and removes UI-only row identifiers', () => {
  const value = draft()
  assert.deepEqual(validateAgentDraft(value), {})
  const payload = toAgentPayload(value)
  assert.equal(payload.input_schema[0].id, undefined)
  assert.equal(payload.output_schema[0].id, undefined)
  assert.equal(payload.description, null)
  assert.deepEqual(payload.tool_keys, ['calculator'])
})

test('reports missing prompt variables and duplicate field names', () => {
  const value = draft()
  value.prompt_template = 'Plan for {unknown}'
  value.input_schema[1].name = 'product'
  const errors = validateAgentDraft(value)
  assert.match(errors.prompt_template, /unknown/)
  assert.match(errors['input_schema.b.name'], /already used/)
})

test('requires an input and rejects malformed braces', () => {
  const value = draft()
  value.input_schema = []
  value.prompt_template = 'Plan for {product'
  const errors = validateAgentDraft(value)
  assert.match(errors.input_schema, /at least one/)
  assert.match(errors.prompt_template, /braces/)
})

test('treats doubled braces as literal text', () => {
  const result = promptVariables('Return {{"product": "{product}"}}')
  assert.equal(result.error, null)
  assert.deepEqual([...result.variables], ['product'])
})

test('limits dynamic schemas to 30 fields', () => {
  const value = draft()
  value.input_schema = Array.from({ length: 31 }, (_, index) => ({
    id: `row-${index}`, name: `field_${index}`, type: 'string', description: '', required: true,
  }))
  value.output_schema = Array.from({ length: 31 }, (_, index) => ({
    id: `output-${index}`, name: `result_${index}`, type: 'string', description: '',
  }))
  value.prompt_template = 'Summarize the provided values.'

  const errors = validateAgentDraft(value)

  assert.match(errors.input_schema, /30/)
  assert.match(errors.output_schema, /30/)
})
