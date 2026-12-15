import brandJson from '@brand/brand.json'

export type Brand = {
  name: string
  publisher: string
  displayName: string
  description: string
  viewTitle: string
  repository?: string
  galleryBanner?: {color: string, theme: 'dark' | 'light'}
  docsUrl?: string
}

export const brand = brandJson as Brand
