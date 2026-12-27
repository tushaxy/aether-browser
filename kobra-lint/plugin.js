/** Kobra's own lint rules, for ESLint and Oxlint: what `@shadcn/lint` cannot know about a project that has Kobra installed. Plain JavaScript with no packages, since it ships into the reader's project as a file. */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'

/** A raw element and the component that replaces it, by the file `shadcn add` writes. */
const ELEMENTS = {
  button: ['button', 'Button'],
  input: ['input', 'Input'],
  textarea: ['textarea', 'Textarea'],
  select: ['select', 'Select'],
  label: ['label', 'Label'],
  dialog: ['dialog', 'Dialog'],
  table: ['table', 'Table'],
  progress: ['progress', 'Progress'],
  hr: ['separator', 'Separator'],
  kbd: ['kbd', 'Kbd'],
}
/** An input that is another control altogether; a type missing from both lists is a text field. */
const INPUT_TYPES = {
  checkbox: ['checkbox', 'Checkbox'],
  radio: ['radio-group', 'RadioGroup'],
  range: ['slider', 'Slider'],
}
const NOT_A_FIELD = new Set(['hidden', 'file', 'submit', 'reset', 'button', 'image', 'color'])

const FOLDERS = ['src/components/ui', 'components/ui', 'app/components/ui']

/** Where this project keeps its components and what it imports them by, read once per working directory. */
const projects = new Map()
function projectAt(cwd, options) {
  const key = `${cwd}\n${options.ui ?? ''}\n${options.import ?? ''}`
  const held = projects.get(key)
  if (held) return held
  let alias = options.import
  try {
    const config = JSON.parse(readFileSync(join(cwd, 'components.json'), 'utf8'))
    alias ??=
      config.aliases?.ui ?? (config.aliases?.components && `${config.aliases.components}/ui`)
  } catch {
    /* No `components.json`: the defaults below are what `shadcn init` writes. */
  }
  alias ??= '@/components/ui'
  const folder =
    options.ui ??
    [alias.replace(/^[@~]\//, 'src/'), alias.replace(/^[@~]\//, ''), ...FOLDERS].find((path) =>
      existsSync(join(cwd, path)),
    )
  const project = { alias, folder: folder ? join(cwd, folder) : null, installed: new Map() }
  projects.set(key, project)
  return project
}

function installed(project, slug) {
  if (!project.folder) return false
  if (!project.installed.has(slug))
    project.installed.set(slug, existsSync(join(project.folder, `${slug}.tsx`)))
  return project.installed.get(slug)
}

const attribute = (node, name) =>
  node.attributes.find((each) => each.type === 'JSXAttribute' && each.name.name === name)
const literal = (attr) =>
  attr?.value?.type === 'Literal' && typeof attr.value.value === 'string' ? attr.value.value : null

const noRawElements = {
  meta: {
    type: 'problem',
    docs: { description: 'A raw element where this project has the Kobra component for it.' },
    schema: [
      {
        type: 'object',
        properties: { ui: { type: 'string' }, import: { type: 'string' } },
        additionalProperties: false,
      },
    ],
    messages: {
      raw: 'Raw <{{element}}>: this project has Kobra’s {{component}}. Import it from "{{from}}" and use its variants, sizes and props, so it gets the surface, press, focus ring and states the rest of the app has.',
    },
  },
  create(context) {
    const project = projectAt(context.cwd ?? process.cwd(), context.options[0] ?? {})
    if (!project.folder) return {}
    /* The components are where raw elements belong. */
    const inside = relative(project.folder, dirname(context.filename))
    if (inside === '' || (!inside.startsWith('..') && !inside.startsWith(sep))) return {}

    return {
      JSXOpeningElement(node) {
        if (node.name.type !== 'JSXIdentifier') return
        const tag = node.name.name
        let match = ELEMENTS[tag]
        if (tag === 'input') {
          const type = literal(attribute(node, 'type'))
          if (type && NOT_A_FIELD.has(type)) return
          match = (type && INPUT_TYPES[type]) || match
        }
        /* A `div` made into a button is one the hard way. */
        if (!match && /^[a-z]/.test(tag) && literal(attribute(node, 'role')) === 'button')
          match = ELEMENTS.button
        if (!match || !installed(project, match[0])) return
        context.report({
          node,
          messageId: 'raw',
          data: { element: tag, component: match[1], from: `${project.alias}/${match[0]}` },
        })
      },
    }
  },
}

/** "Saving…", "Loading...": a label rewritten into a status. */
const STATUS = /(?:…|\.\.\.)\s*$/
const textOf = (node) =>
  node.type === 'Literal' && typeof node.value === 'string'
    ? node.value
    : node.type === 'TemplateLiteral' && node.expressions.length === 0
      ? node.quasis[0].value.cooked
      : node.type === 'JSXText'
        ? node.value
        : null
/** The status a child turns into while waiting, if it does: `busy ? 'Saving…' : 'Save'`, `busy && 'Saving…'`, or either around a fragment or element holding the words. */
function statusIn(node) {
  if (!node) return null
  const own = textOf(node)
  if (own !== null) return STATUS.test(own) ? own.trim() : null
  switch (node.type) {
    case 'JSXExpressionContainer':
      return statusIn(node.expression)
    case 'ConditionalExpression':
      return statusIn(node.consequent) ?? statusIn(node.alternate)
    case 'LogicalExpression':
      return statusIn(node.right)
    case 'JSXFragment':
    case 'JSXElement':
      for (const child of node.children) {
        const found = statusIn(child)
        if (found) return found
      }
      return null
    default:
      return null
  }
}
const conditional = (node) =>
  node.type === 'JSXExpressionContainer' &&
  (node.expression.type === 'ConditionalExpression' || node.expression.type === 'LogicalExpression')

const noLabelSwap = {
  meta: {
    type: 'problem',
    docs: { description: 'A button whose label is rewritten into a status while it waits.' },
    schema: [],
    messages: {
      swap: 'This button’s label becomes "{{status}}" while it waits. Keep the label and pass `loading` to Kobra’s Button: the label turns out of view and a spinner turns in, the button keeps its width and its name, and repeat presses are dropped.',
    },
  },
  create(context) {
    return {
      JSXElement(node) {
        const name = node.openingElement.name
        if (name.type !== 'JSXIdentifier' || !/^(?:button|\w*Button)$/.test(name.name)) return
        for (const child of node.children) {
          if (!conditional(child)) continue
          const status = statusIn(child)
          if (status) context.report({ node: child, messageId: 'swap', data: { status } })
        }
      },
    }
  },
}

const plugin = {
  meta: { name: 'kobra' },
  rules: { 'no-raw-elements': noRawElements, 'no-label-swap': noLabelSwap },
}

export default plugin
