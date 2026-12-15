import type {User} from '@/models/User'

import {BASE_URL, apiClient} from '@/api/ApiClient'

export type ConnectionCheck =
  | {status: 'ok', username: string}
  | {status: 'rejected'}
  | {status: 'unreachable', message: string}

const REJECTED = [401, 403]

export const checkConnection = async (url: string, token: string): Promise<ConnectionCheck> => {
  try {
    const response = await fetch(`${ url.replace(/\/+$/, '') }${ BASE_URL }/profile/`, {headers: {Authorization: `Token ${ token }`}, redirect: 'follow'})

    if (REJECTED.includes(response.status)) return {status: 'rejected'}
    if (!response.ok) return {status: 'unreachable', message: `The portal answered ${ response.status }.`}

    const user = await response.json().catch(() => undefined) as Partial<User> | undefined

    if (!user) return {status: 'unreachable', message: 'The address answered, but not like a Security Portal.'}

    return {status: 'ok', username: user.username ?? ''}
  } catch (error) {
    return {status: 'unreachable', message: error instanceof Error ? error.message : String(error)}
  }
}

export default {
  getItem() {
    return apiClient.get<User>('/profile/')
  },
}
