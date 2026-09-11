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
  logo: '/logo.svg',
  logoEmail: '/logo-email.png',
  logoDark: '/logo-dark.svg',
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
    demoVideo: '/grubbit-demo.mp4'
  },
  features: {
    features: [
      {
        title: 'Multi-Location Management',
        description:
          'Manage branches and restaurant brands from one dashboard.',
        illustration: '/feat-multi-2d.png'
      },
      {
        title: 'QR Code Ordering',
        description:
          'Diners scan table-specific QR codes to browse your menu and place orders from their phones.',
        illustration: '/feat-qr-2d.png'
      },
      {
        title: 'Live Order Tracking',
        description:
          'Order status updates keep the kitchen and front of house in sync.',
        illustration: '/feat-track-2d.png'
      },
      {
        title: 'Global Tax Configuration',
        description: 'Configure regional sales tax rules for each restaurant.',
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
          'Guests scan, order, and pay while your kitchen receives each ticket.',
        icon: 'ChefHat'
      }
    ]
  },
  teams: {
    description:
      'Manage a cafe or growing chain from one place while keeping each location consistent.',
    cards: [
      {
        role: 'Owners & Operators',
        title: 'Clarity Across Every Outlet',
        description:
          'Compare performance, top dishes, and order volume across every location.',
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
          'Route orders to the kitchen in real time to reduce errors, queues, and repeated updates.',
        bullets: [
          'Table-specific QR codes for direct orders',
          'Clear view of open and completed tickets',
          'Automatic bill split and payment tracking'
        ]
      },
      {
        role: 'Cloud Kitchens & Chains',
        title: 'Scale Without Losing Control',
        description:
          'Set menus, prices, and tax rules across brands. Keep local specials for each location.',
        bullets: [
          'Central control, local flexibility',
          'Billing for multiple currencies and regions',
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
      'See how restaurants use Grubbitt to improve the guest experience.',
    featured: {
      quote:
        'Grubbitt has changed how we handle our rush hours. Our staff can focus more on hospitality than taking orders.',
      author: 'Restaurant Owner',
      role: 'Independent Restaurant'
    }
  },
  contact: {
    description: 'Modernize your operations with Grubbitt. Send us a message.',
    email: 'hello@grubbitt.com',
    successMessage: "We received your message. We'll reply within 24 hours.",
    errorMessage:
      "We couldn't send your message. Check your connection and try again.",
    expectationMessage: "We'll reach out within 24 hours.",
    form: {
      nameLabel: 'Full name',
      emailLabel: 'Email address',
      phoneLabel: 'Phone number',
      phoneOptional: 'Optional',
      subjectLabel: 'Subject',
      subjectPlaceholder: 'What is this about…',
      messageLabel: 'Message',
      messagePlaceholder: 'How can we help…',
      submitLabel: 'Send message',
      submitPending: 'Sending…'
    }
  },
  pricing: {
    hero: {
      title: [
        { text: 'Clear,' },
        { text: 'Transparent', type: 'accent' as const, br: true },
        { text: 'Pricing', type: 'default' as const }
      ],
      description:
        'See every charge before you subscribe. Run the platform from the devices your team already uses.',
      illustration: '/pricing-light.png',
      illustrationDark: '/pricing-dark.png',
      badges: [
        { text: 'Free Setup', color: 'green' },
        { text: 'Cancel Anytime', color: 'orange' },
        { text: 'No Credit Card Required', color: 'green' }
      ]
    },
    section: {
      title: [
        { text: 'Clear,' },
        { text: 'Transparent,', type: 'accent' as const, br: true },
        { text: 'Built for Growth', type: 'muted' as const }
      ],
      description:
        'Choose a plan for one location or a growing restaurant group.',
      billing: {
        monthly: 'Monthly',
        annual: 'Annual',
        discount: '-17%'
      }
    }
  },
  marketing: {
    skipToContent: 'Skip to content',
    header: {
      primaryNavigationLabel: 'Primary',
      mobileNavigationLabel: 'Mobile',
      navigation: [
        { label: 'Features', href: '/#features' },
        { label: 'How It Works', href: '/#how-it-works' },
        { label: 'Reviews', href: '/#testimonials' },
        { label: 'Pricing', href: '/pricing' },
        { label: 'Contact', href: '/contact-us' }
      ],
      login: 'Log In',
      mobileLogin: 'Log In to Dashboard',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
      primaryCta: 'Start for free'
    },
    hero: {
      description:
        'Guests scan your menu, order, and pay from their phones when they are ready.',
      benefits: {
        qr: {
          title: 'QR Code Access',
          description: 'Open the menu without an app'
        },
        orders: {
          title: 'Direct Ordering',
          description: 'Send orders straight to your team'
        }
      },
      screenAlt: 'Vegetarian menu on a phone'
    },
    features: {
      previewLabel: 'Product Preview',
      previewLead: 'See the',
      previewTitle: {
        accent: 'Guest',
        rest: 'Ordering Flow'
      },
      previewDescription:
        'See how guests scan, browse, order, and pay from their phones.',
      previewPoints: [
        'No app required',
        'Live kitchen updates',
        'Digital payments'
      ],
      previewCta: 'Try the menu ordering experience',
      demoLabel: 'Guest ordering walkthrough',
      pauseDemo: 'Pause demo',
      playDemo: 'Play demo',
      phoneTime: '9:41'
    },
    howItWorks: {
      title: {
        from: 'From',
        zero: 'Zero',
        to: 'to',
        live: 'Live',
        duration: 'in Minutes'
      },
      teamsTitle: {
        lead: 'Built for',
        accent: 'Hospitality',
        suffix: 'Teams'
      },
      illustrationAlt: 'Restaurant team using the kitchen workflow'
    },
    testimonials: {
      badge: 'Trusted by Restaurant Teams',
      starRating: '5 out of 5 stars'
    },
    pricing: {
      pageTitle: 'Pricing',
      pageDescription:
        'Compare Grubbitt plans, included features, and pricing for your restaurant.',
      billingCycleLabel: 'Billing cycle',
      currencyLabel: 'Currency',
      popular: 'Most Popular',
      customPrice: 'Custom',
      getStarted: 'Get started',
      comparisonCta: 'Compare all plan features',
      includes: 'Includes',
      unlimited: 'Unlimited',
      includedSuffix: 'included',
      monthlySuffix: 'mo',
      annualSuffix: 'yr',
      heroAlt: 'Grubbitt pricing overview',
      heroDarkAlt: 'Grubbitt pricing overview in dark mode',
      comparison: {
        title: 'Compare Plans and Features',
        description: 'Compare every plan side by side. Prices appear above.',
        featureColumn: 'Features',
        popular: 'Popular',
        included: 'Included',
        notIncluded: 'Not included',
        unlimited: 'Unlimited',
        upTo: 'Up to'
      }
    },
    contact: {
      pageTitle: 'Contact Us',
      pageDescription:
        'Contact the Grubbitt team about QR ordering for your restaurant.',
      title: {
        lead: "Let's",
        accent: 'Talk!'
      },
      placeholders: {
        name: 'Alex Morgan',
        email: 'alex@example.com',
        phone: '+1 555 010 2040'
      },
      illustrationAlt: 'Contact the Grubbitt team',
      illustrationDarkAlt: 'Contact the Grubbitt team in dark mode'
    },
    contactCta: {
      titlePrefix: 'Grow With',
      description:
        'Start with a free account and explore digital menus, QR ordering, and billing. Contact us for a tailored setup.',
      primaryCta: 'Get started for free',
      emailPrefix: 'Talk to our team first. Email us at'
    },
    footer: {
      copyright: 'All rights reserved.',
      legalNav: 'Legal',
      terms: 'Terms',
      privacy: 'Privacy'
    }
  },
  legal: {
    lastUpdated: 'September 6, 2026'
  }
}
