# Twilight Halo

Twilight Halo is a comprehensive, multi-tenant SaaS platform designed to modernize restaurant operations, streamline table-side ordering, and simplify billing. It empowers restaurant owners to manage multiple locations (organizations), digitize their menus via table-specific QR codes, and seamlessly handle payments and invoicing tailored for both the Indian and US markets.

## 🚀 Key Features

- **Multi-Tenant Architecture:** Built as a SaaS platform, users can create and manage multiple restaurant instances under a single account (similar to organizations).
- **QR-Code Based Table Ordering:** Customers scan a table-specific QR code to access the digital menu, add items to their cart, and place orders directly from their smartphones.
- **Comprehensive Order Management:** Staff and admins can efficiently track orders by source (e.g., Table 1), approve, edit, mark as complete, or cancel orders in real-time.
- **Global Taxation & Localization:** Designed for international flexibility (primarily India and the USA), featuring a robust taxation module (e.g., GST), and configurable currency, location, and region settings per restaurant.
- **Integrated Payments:** Built-in support to securely store payment gateway credentials. Includes integrations with **Razorpay** (India) and **Stripe** (USA) for processing customer orders and handling SaaS subscription billing.
- **Automated Billing & Communication:** Capture customer contact details (email, phone) during checkout. Generate comprehensive bills and automatically dispatch invoices via Email, SMS, or WhatsApp.
- **Role-Based Access Control (RBAC):**
  - **System Level:** Root User (Platform Owner) & Normal Users (Subscribers).
  - **Restaurant Level:** Admin (Restaurant Owner) & Staff (Waiters, Cashiers).
- **Analytics & Reporting:** Detailed sales, orders, and payment tracking with comprehensive reporting tools for restaurant admins.
- **Secure Integrations:** Safely store and manage third-party API credentials for payment gateways, communication services, and more within each restaurant's isolated environment.

## 🛠️ Core Workflows

1. **Onboarding:** A user signs up, creates a restaurant workspace, sets localized configurations (currency, region), and adds menu items.
2. **Operations:** Admins invite staff members and generate QR codes linked to specific tables.
3. **Ordering:** A diner scans the QR code, browses the digital menu, enters their contact details, and places an order (with an option to pay upfront).
4. **Fulfillment & Invoicing:** The kitchen/staff receives the order, processes it, and upon completion, generates an invoice that is instantly sent to the customer's phone or email.
