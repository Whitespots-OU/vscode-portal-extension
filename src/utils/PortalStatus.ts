import {EventEmitter} from 'vscode'

export enum PortalStatus {
  LOADING = 'loading',
  LOADED = 'loaded',
  NO_REPOSITORY = 'no_repository',
  NOT_FOUND = 'not_found',
  FAILED = 'failed',
}

const changed = new EventEmitter<void>()

export const onDidChangePortalStatus = changed.event

export const portal = {
  status: PortalStatus.LOADING,
  message: undefined as string | undefined,
}

export const setPortalStatus = (status: PortalStatus, message?: string) => {
  portal.status = status
  portal.message = message
  changed.fire()
}
