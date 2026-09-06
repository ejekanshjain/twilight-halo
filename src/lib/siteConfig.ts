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
  logo: '/logo-light.png',
  logoDark: '/logo-dark.png',
  tagline: 'Scan. Order. Pay!',
  description: `Turn tables faster with QR ordering. Increase average order values with Grubbitt's zero-hardware digital menu. Guests order and pay from their phones, which means smoother shifts and happier diners.`,
  hero: {
    title: 'Turn Tables Faster with QR Ordering',
    heroPlatter: '/hero-platter.png',
    heroPlatterDark: '/hero-platter-dark.png',
    heroScreen: '/hero-screen.png',
    cta: {
      primary: 'Get started for free',
      secondary: 'Watch demo'
    },
    demoVideo: '/grubbit-demo.mp4',
    demoUrl: '/demo'
  },
  features: {
    title: 'Everything You Need to Run Your',
    highlight: 'Restaurants',
    description:
      'Grubbitt covers menus, orders, tax, and billing from scan to payment.',
    previewDescription:
      'See how restaurants use QR ordering to turn tables faster and increase average order values.',
    features: [
      {
        title: 'Multi-Location Management',
        description:
          'Manage multiple branches or entirely different restaurant brands all under a single unified dashboard.',
        illustration: '/feat-multi-2d.png'
      },
      {
        title: 'QR Code Ordering',
        description:
          'Diners scan table-specific QR codes to browse your menu and place orders instantly on their phones.',
        illustration: '/feat-qr-2d.png'
      },
      {
        title: 'Live Order Tracking',
        description:
          'Order statuses update within seconds, so kitchen and front-of-house stay in sync.',
        illustration: '/feat-track-2d.png'
      },
      {
        title: 'Global Tax Configuration',
        description:
          'Configure India GST and US sales tax rules per restaurant.',
        illustration: '/feat-tax-2d.png'
      },
      {
        title: 'Automated Billing',
        description:
          'Generate invoices and email digital receipts to your customers.',
        illustration: '/feat-bill-2d.png'
      },
      {
        title: 'Custom Brand Themes',
        description: 'Set the colors of your digital menu to match your brand.',
        illustration: '/feat-theme-2d.png'
      }
    ]
  },
  howItWorks: {
    title: 'From Zero to Live in Minutes',
    description:
      'Set up your restaurant, generate codes, and take orders without new hardware.',
    steps: [
      {
        title: 'Create Account',
        description:
          'Sign up and configure your restaurant profile, timezone, and local currency.',
        icon: 'UserPlus'
      },
      {
        title: 'Build Menu',
        description:
          'Add dishes, categories, and tax rates from one workspace.',
        icon: 'Layout'
      },
      {
        title: 'Generate QR Codes',
        description:
          'Print unique QR codes customized for every table in your dining area.',
        icon: 'QrCode'
      },
      {
        title: 'Take Orders',
        description:
          'Customers scan, order, and pay directly while your kitchen receives tickets instantly.',
        icon: 'ChefHat'
      }
    ]
  },
  teams: {
    title: 'Hospitality Teams',
    description:
      'Whether you run a cafe or a growing chain, Grubbitt keeps each location consistent and compliant.',
    cards: [
      {
        role: 'Owners & Operators',
        title: 'Clarity Across Every Outlet',
        description:
          'See performance, top dishes, and order volume in one place so you can make faster, data-backed decisions.',
        bullets: [
          'Consolidated menu and tax settings',
          'Role-based access for your team',
          'Works across dine-in, takeaway, and delivery'
        ]
      },
      {
        role: 'Managers & Staff',
        title: 'Less Manual Work, Smoother Shifts',
        description:
          'Reduce order errors, long queues, and back-and-forth with the kitchen using real-time order routing.',
        bullets: [
          'Table-specific QR codes for instant orders',
          'Clear view of open and completed tickets',
          'Automatic bill split and payment tracking'
        ]
      },
      {
        role: 'Cloud Kitchens & Chains',
        title: 'Scale Without Losing Control',
        description:
          'Standardize menus, pricing, and tax rules across every brand while still configuring per-location specials.',
        bullets: [
          'Central control, local flexibility',
          'Multi-currency and region-ready billing',
          'API-first foundation for future integrations'
        ]
      }
    ]
  },
  testimonials: {
    title: 'What Restaurant',
    highlight: 'Partners',
    suffix: 'Are Saying',
    description:
      'Restaurants that upgraded their guest experience with Grubbitt.',
    featured: {
      quote:
        'Grubbitt has changed how we handle our rush hours. Our staff can focus more on hospitality than taking orders.',
      author: 'Restaurant Owner',
      role: 'Girnar Villa',
      image: ''
    }
  },
  contact: {
    description: 'Ready to modernize your operations? Send us a message.',
    location: 'Udaipur, RJ, India',
    email: 'hello@grubbitt.com',
    successMessage: "Your message is on its way. We'll reply within 24 hours.",
    errorMessage: 'Something went wrong. Please try again.',
    expectationMessage: "We'll reach out within 24 hours.",
    form: {
      nameLabel: 'Full Name',
      emailLabel: 'Email Address',
      phoneLabel: 'Phone Number',
      phoneOptional: 'Optional',
      phoneMicrocopy: "We'll only use this to schedule your demo.",
      subjectLabel: 'Subject',
      subjectPlaceholder: 'What is this about?',
      messageLabel: 'Message',
      messagePlaceholder: 'How can we help?',
      submitLabel: 'Send message'
    }
  },
  pricing: {
    hero: {
      title: [
        { text: 'Clear.' },
        { text: 'Transparent.', type: 'accent', br: true },
        { text: 'Pricing.', type: 'default' }
      ],
      description:
        'See every charge before you subscribe. Run the platform from the devices your team already uses.',
      illustration: '/pricing-light.png',
      illustrationDark: '/pricing-dark.png',
      badges: [
        { text: 'Free setup', color: 'green' },
        { text: 'Cancel anytime', color: 'orange' },
        { text: 'No credit card required', color: 'green' }
      ]
    },
    section: {
      title: [
        { text: 'Clear.' },
        { text: 'Transparent.', type: 'accent', br: true },
        { text: 'Built for Growth.', type: 'muted' }
      ],
      description:
        'Choose the plan that fits your business. Scale as you grow.',
      billing: {
        monthly: 'Monthly',
        annual: 'Annual',
        discount: '-17%'
      }
    }
  },
  legal: {
    lastUpdated: 'September 6, 2026'
  }
}
