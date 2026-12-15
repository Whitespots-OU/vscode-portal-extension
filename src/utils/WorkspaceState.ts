import type {Finding} from '@/models/Finding'

import {context} from './Context'

export default {
  get findingList() {
    return context.workspaceState.get<Finding[]>('findingList') ?? []
  },
  set findingList(value: Finding[]) {
    context.workspaceState.update('findingList', value)
  },

  get findingsCount() {
    return context.workspaceState.get<number>('findingsCount') ?? 0
  },
  set findingsCount(value: number) {
    context.workspaceState.update('findingsCount', value)
  },
}
