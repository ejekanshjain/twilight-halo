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
  logo: '/grubbitt-light-logo.png',
  logoDark: '/grubbitt-dark-logo.png',
  tagline: 'Scan. Order. Pay!',
  description: `Turn Tables Faster with Smart QR Ordering. Empower your staff and increase average order values with Grubbitt's zero-hardware digital menu. Guests order and pay from their phones—giving you smoother shifts and happier diners.`,
  hero: {
    title: 'Turn Tables Faster with Smart QR Ordering',
    heroPlatter: '/hero-platter.png',
    heroPlatterDark: '/hero-platter-dark.png',
    heroScreen: '/hero-screen.png',
    cta: {
      primary: 'Get Started for Free',
      secondary: 'Watch Demo'
    },
    demoVideo: '/grubbit-demo.mp4',
    demoUrl: '/demo'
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
          'Real-time order statuses keep your kitchen and front-of-house perfectly synchronized at all times.',
        illustration: '/feat-track-2d.png'
      },
      {
        title: 'Global Tax Configuration',
        description:
          'Flexible taxation rules like India GST and standard sales taxes ensure you stay compliant effortlessly.',
        illustration: '/feat-tax-2d.png'
      },
      {
        title: 'Automated Billing',
        description:
          'Generate invoices instantly and send digital receipts via Email or WhatsApp right to your customers.',
        illustration: '/feat-bill-2d.png'
      },
      {
        title: 'Custom Brand Themes',
        description:
          "Personalize the colors and vibe of your digital menus to perfectly match your restaurant's unique identity.",
        illustration: '/feat-theme-2d.png'
      }
    ]
  },
  howItWorks: {
    title: 'From zero to live in minutes',
    description:
      'Set up your restaurant, generate codes, and start taking orders today without any complex hardware installations.',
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
          'Add your dishes, categories, and set up your tax rates with easy-to-use tools.',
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
      'Whether you run a single cafe or a fast-growing chain, Grubbitt keeps every location consistent, compliant, and easy to operate.',
    cards: [
      {
        role: 'Owners & Operators',
        title: 'Clarity across every outlet',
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
        title: 'Less manual work, smoother shifts',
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
        title: 'Scale without losing control',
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
      'Join hundreds of forward-thinking restaurants that have upgraded their guest experience with Grubbitt.',
    featured: {
      quote:
        'Grubbitt has completely changed how we handle our rush hours. Table turnover is up by 25%, and our staff can focus more on hospitality than taking orders.',
      author: 'Restaurant Owner',
      role: 'Girnar Villa',
      image: ''
    }
  },
  contact: {
    title: "Let's Talk!",
    description: 'Ready to modernize your operations? Our team is standing by.',
    address: '123 Halo Avenue, Tech Park',
    location: 'Udaipur, RJ, India',
    email: 'hello@grubbitt.com',
    phone: 'Coming Soon',
    successMessage:
      'Your message has been sent successfully. We will get back to you soon!',
    errorMessage: 'Something went wrong. Please try again.',
    expectationMessage: "We'll reach out within 24 hours.",
    form: {
      nameLabel: 'Full Name',
      emailLabel: 'Email Address',
      phoneLabel: 'Phone Number',
      phoneOptional: 'Optional',
      phoneMicrocopy: "We'll only use this to schedule your demo.",
      messageLabel: 'Message',
      messagePlaceholder: 'How can we help?'
    }
  },
  pricing: {
    hero: {
      title: [
        { text: 'Simple.' },
        { text: 'Transparent.', type: 'accent', br: true },
        { text: 'Pricing.', type: 'default' }
      ],
      description:
        'No hidden fees. No complex hardware. Just a straightforward platform to help your restaurant grow.',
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
        { text: 'Simple.' },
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
  }
}
