const fieldNamePattern = /^[a-zA-Z_][a-zA-Z0-9_]*$/

export function promptVariables(template) {
  const variables = new Set()

  for (let index = 0; index < template.length;) {
    const character = template[index]
    if (character === '{') {
      if (template[index + 1] === '{') {
        index += 2
        continue
      }
      const closing = template.indexOf('}', index + 1)
      if (closing === -1 || template.slice(index + 1, closing).includes('{')) {
        return { variables, error: 'Check the braces in the prompt template.' }
      }
      const name = template.slice(index + 1, closing)
      if (!fieldNamePattern.test(name)) {
        return { variables, error: 'Use simple variables such as {product_name}.' }
      }
      variables.add(name)
      index = closing + 1
      continue
    }
    if (character === '}') {
      if (template[index + 1] === '}') {
        index += 2
        continue
      }
      return { variables, error: 'Check the braces in the prompt template.' }
    }
    index += 1
  }

  return { variables, error: null }
}

export function validateAgentDraft(draft) {
  const errors = {}

  if (!draft.name.trim()) errors.name = 'Enter an agent name.'
  if (!draft.role.trim()) errors.role = 'Describe the agent role.'
  if (!draft.prompt_template.trim()) errors.prompt_template = 'Write a prompt template.'
  if (draft.input_schema.length === 0) errors.input_schema = 'Add at least one input field.'
  if (draft.input_schema.length > 30) errors.input_schema = 'Use no more than 30 input fields.'
  if (draft.output_schema.length > 30) errors.output_schema = 'Use no more than 30 output fields.'

  for (const [schemaName, rows] of [
    ['input_schema', draft.input_schema],
    ['output_schema', draft.output_schema],
  ]) {
    const seen = new Set()
    for (const row of rows) {
      const name = row.name.trim()
      const key = `${schemaName}.${row.id}.name`
      if (!fieldNamePattern.test(name)) {
        errors[key] = 'Use letters, numbers, and underscores; start with a letter or underscore.'
      } else if (seen.has(name)) {
        errors[key] = 'This field name is already used.'
      }
      seen.add(name)
    }
  }

  if (draft.prompt_template.trim()) {
    const { variables, error } = promptVariables(draft.prompt_template)
    if (error) {
      errors.prompt_template = error
    } else {
      const inputNames = new Set(draft.input_schema.map((row) => row.name.trim()))
      const missing = [...variables].filter((name) => !inputNames.has(name))
      if (missing.length > 0) {
        errors.prompt_template = `Add input ${missing.length === 1 ? 'field' : 'fields'} for: ${missing.join(', ')}.`
      }
    }
  }

  return errors
}

export function toAgentPayload(draft) {
  return {
    name: draft.name.trim(),
    description: draft.description.trim() || null,
    role: draft.role.trim(),
    prompt_template: draft.prompt_template.trim(),
    input_schema: draft.input_schema.map(({ name, type, description, required }) => ({
      name: name.trim(), type, description: description.trim(), required,
    })),
    output_schema: draft.output_schema.map(({ name, type, description }) => ({
      name: name.trim(), type, description: description.trim(),
    })),
    tool_keys: [...draft.tool_keys],
  }
}
