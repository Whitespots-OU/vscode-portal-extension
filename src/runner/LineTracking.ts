import type {Position, TextDocumentContentChangeEvent} from 'vscode'

export type LineEdit = {
  start: Pick<Position, 'line' | 'character'>
  end: Pick<Position, 'line' | 'character'>
  text: string
}

export type TrackedLine = {line: number, edited: boolean}

export const toLineEdit = ({range, text}: TextDocumentContentChangeEvent): LineEdit => ({start: range.start, end: range.end, text})

const insertsLinesBefore = ({start, end, text}: LineEdit, line: number): boolean => {
  return start.line === line && end.line === line && end.character === 0 && text.endsWith('\n')
}

export const moveLine = (line: number, edit: LineEdit): TrackedLine => {
  const {start, end, text} = edit
  const added = text.split('\n').length - 1
  const moved = line + added - (end.line - start.line)

  if (start.line > line) return {line, edited: false}
  if (end.line < line || insertsLinesBefore(edit, line)) return {line: moved, edited: false}
  if (start.line < line && end.line === line) return {line: moved, edited: end.character > 0}

  return {line: Math.min(line, start.line + added), edited: true}
}

export const moveLineThrough = (line: number, edits: LineEdit[]): TrackedLine => {
  return edits.reduce<TrackedLine>((result, edit) => {
    const next = moveLine(result.line, edit)

    return {line: next.line, edited: result.edited || next.edited}
  }, {line, edited: false})
}
