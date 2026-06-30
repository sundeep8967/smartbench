import { MetadataRoute } from 'next'
 
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: [
        '/',
        '/how-it-works',
        '/who-its-for',
        '/contact-us',
        '/coming-soon'
      ],
      disallow: [
        '/dashboard/',
        '/api/',
        '/login',
        '/onboarding',
        '/auth/'
      ],
    },
    sitemap: 'https://www.smartbench.app/sitemap.xml',
  }
}
