/**
 * @fileoverview Application-wide site configuration.
 *
 * Centralized configuration for brand identity, contact information,
 * and other site-wide settings used across layouts, headers, and email templates.
 *
 * @module lib/siteConfig
 */

/**
 * Site configuration object
 */
export const siteConfig = {
  name: 'Grubbitt',
  logo: '/grubbitt-logo.png',
  logoDark: '/grubbitt-dark-logo.png',
  tagline: 'Scan. Order. Enjoy!',
  description:
    'Grubbitt is a QR based restaurant menu and ordering system designed to enhance the dining experience. It allows customers to view menus, place orders, and make payments directly from their smartphones, reducing wait times and improving service efficiency.',
  hero: {
    title: 'The Modern Way to Order & Pay',
    cta: {
      primary: 'Get Started for Free',
      secondary: 'Book a Demo'
    }
  },
  contact: {
    address: '123 Halo Avenue, Tech Park',
    location: 'Udaipur, RJ, India',
    email: 'hello@grubbitt.com',
    phone: 'Coming Soon'
  }
}
