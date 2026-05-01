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
  features: {
    title: 'Everything you need to run your',
    highlight: 'Restaurants',
    description:
      'Grubbitt provides a complete suite of tools to modernize your operations, increase table turnover, and delight your customers from scan to pay.',
    features: [
      {
        title: 'Multi-Location Management',
        description:
          'Manage multiple branches or entirely different restaurant brands all under a single unified dashboard.',
        illustration: '/feat-multi.png'
      },
      {
        title: 'QR Code Ordering',
        description:
          'Diners scan table-specific QR codes to browse your menu and place orders instantly on their phones.',
        illustration: '/feat-qr.png'
      },
      {
        title: 'Live Order Tracking',
        description:
          'Real-time order statuses keep your kitchen and front-of-house perfectly synchronized at all times.',
        illustration: '/feat-track.png'
      },
      {
        title: 'Global Tax Configuration',
        description:
          'Flexible taxation rules like India GST and standard sales taxes ensure you stay compliant effortlessly.',
        illustration: '/feat-tax.png'
      },
      {
        title: 'Automated Billing',
        description:
          'Generate invoices instantly and send digital receipts via Email or WhatsApp right to your customers.',
        illustration: '/feat-bill.png'
      },
      {
        title: 'Custom Brand Themes',
        description:
          'Personalize the colors and vibe of your digital menus to perfectly match your restaurant’s unique identity.',
        illustration: '/feat-theme.png'
      }
    ],
    suffix: 'Works',
    steps: [
      {
        title: 'Scan QR at Table',
        description:
          'Diners scan a unique QR code on their table to open your menu instantly.',
        icon: 'Smartphone'
      },
      {
        title: 'Place Order',
        description:
          'Customers customize their meal and place orders directly from their device.',
        icon: 'Utensils'
      },
      {
        title: 'Kitchen Prep',
        description:
          'Orders are sent instantly to the kitchen for preparation, minimizing wait times.',
        icon: 'ChefHat'
      },
      {
        title: 'Instant Pay',
        description:
          'Users pay and tip directly from the digital menu when they are ready to leave.',
        icon: 'Zap'
      }
    ]
  },
  testimonials: {
    title: 'What Restaurant',
    highlight: 'Partners',
    suffix: 'Are Saying',
    description:
      'Join hundreds of forward-thinking restaurants that have upgraded their guest experience with Grubbitt.',
    featured: {
      quote:
        'Grubbitt has completely changed how we handle our rush hours. Table turnover is up by 25%, and our staff can focus more on hospitality than taking orders.',
      author: 'Sarah Jenkins',
      role: 'Owner, The Hearth Kitchen',
      image:
        'https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=100&auto=format&fit=crop'
    }
  },
  contact: {
    address: '123 Halo Avenue, Tech Park',
    location: 'Udaipur, RJ, India',
    email: 'hello@grubbitt.com',
    phone: 'Coming Soon'
  }
}
