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
  url: 'https://www.grubbitt.com',
  sourceCode: {
    label: 'Source Code',
    href: 'https://github.com/ejekanshjain/twilight-halo'
  },
  logo: '/logo.svg',
  logoEmail: '/logo-email.png',
  logoDark: '/logo-dark.svg',
  tagline: 'Scan. Order. Pay!',
  description: `Turn tables faster with QR ordering. Increase average order values with Grubbitt's zero-hardware digital menu. Guests order and pay from their phones, which means smoother shifts and happier diners.`,
  hero: {
    title: 'Turn Tables Faster with QR Ordering',
    heroPlatter: '/hero-platter.png',
    heroPlatterDark: '/hero-platter-dark.png',
    heroScreen: '/hero-screen-light.png',
    heroScreenDark: '/hero-screen-dark.png',
    cta: {
      primary: 'Get Started for Free',
      secondary: 'Watch Demo'
    }
  },
  features: [
    {
      title: 'Multi-Location Management',
      description: 'Manage branches and restaurant brands from one dashboard.'
    },
    {
      title: 'QR Code Ordering',
      description:
        'Diners scan table-specific QR codes to browse your menu and place orders from their phones.'
    },
    {
      title: 'Live Order Tracking',
      description:
        'Order status updates keep the kitchen and front of house in sync.'
    },
    {
      title: 'Global Tax Configuration',
      description: 'Configure regional sales tax rules for each restaurant.'
    },
    {
      title: 'Automated Billing',
      description:
        'Generate invoices and email digital receipts to your customers.'
    }
  ],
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
  teams: [
    {
      title: 'Clarity Across Every Outlet',
      description:
        'Compare performance, top dishes, and order volume across every location.'
    },
    {
      title: 'Less Manual Work, Smoother Shifts',
      description:
        'Route orders to the kitchen in real time to reduce errors, queues, and repeated updates.'
    },
    {
      title: 'Scale Without Losing Control',
      description:
        'Set menus, prices, and tax rules across brands. Keep local specials for each location.'
    }
  ],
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
      submitLabel: 'Send Message',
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
        { label: 'Contact', href: '/contact-us' },
        { label: 'Docs', href: '/docs' }
      ],
      login: 'Log In',
      mobileLogin: 'Log In to Dashboard',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
      primaryCta: 'Start for Free'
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
      title: 'Everything You Need to Run Service',
      highlight: 'Service',
      phone: {
        time: '9:41',
        restaurantName: 'The Green Fork',
        statusTitle: 'Order Confirmed',
        statusDescription: "We'll bring it to your table.",
        orderLabel: 'Order',
        orderNumber: '#1042',
        tableLabel: 'Table',
        tableName: '12',
        items: [
          { name: 'Margherita Pizza', detail: '1 × Large', price: '£18.00' },
          { name: 'Garden Salad', detail: '1 × Regular', price: '£9.00' }
        ],
        totalLabel: 'Total',
        total: '£27.00'
      }
    },
    demo: {
      video: {
        title: 'Product Tour',
        mp4: '/video/grubbitt-tour.mp4',
        webm: '/video/grubbitt-tour.webm',
        poster: '/video/grubbitt-tour-poster.jpg',
        captions: '/video/grubbitt-tour.vtt'
      },
      demoLabel:
        'Product tour: a guest orders from a table, then the team serves, bills, and reports on it',
      captionsLabel: 'English',
      previewLead: 'See the',
      previewTitle: {
        accent: 'Whole',
        rest: 'Service Loop'
      },
      previewDescription:
        'Follow one order from the table QR code to the live board, the invoice, and your reports.',
      previewPoints: [
        'No app for guests',
        'Live order board',
        'Invoices and reports'
      ],
      previewCta: 'Try the Menu Ordering Experience'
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
      getStarted: 'Get Started',
      comparisonCta: 'Compare All Plan Features',
      includes: 'Includes',
      unlimited: 'Unlimited',
      includedSuffix: 'included',
      monthlySuffix: 'mo',
      annualSuffix: 'yr',
      heroAlt: 'Grubbitt pricing overview',
      heroDarkAlt: 'Grubbitt pricing overview in dark mode',
      comparison: {
        title: 'Compare Plans and Features',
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
      primaryCta: 'Get Started for Free',
      emailPrefix: 'Talk to our team first. Email us at',
      downloadsLabel: 'Downloads',
      downloadFormat: 'PDF'
    },
    productGuide: {
      label: 'Product Guide',
      href: '/product-guide.pdf',
      fileName: 'Grubbitt Product Guide.pdf'
    },
    brochure: {
      label: 'Brochure',
      href: '/brochure.pdf',
      fileName: 'Grubbitt Brochure.pdf'
    },
    footer: {
      copyright: 'All rights reserved.',
      navLabel: 'Footer',
      terms: 'Terms',
      privacy: 'Privacy'
    }
  },
  cookieConsent: {
    label: 'Cookie choice',
    description:
      'We use Google Analytics cookies to see how people use these pages. They stay off unless you accept.',
    accepted:
      'You accepted Google Analytics cookies. Select Reject to delete them.',
    rejected:
      'You rejected Google Analytics cookies. Select Accept to turn them on.',
    privacy: 'Privacy Policy',
    accept: 'Accept',
    reject: 'Reject',
    settings: 'Cookie Settings'
  },
  legal: {
    lastUpdated: 'December 2, 2026'
  }
}
