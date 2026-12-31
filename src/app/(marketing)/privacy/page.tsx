import type { Metadata } from 'next'
import {
  ANALYTICS_CONSENT_MONTHS,
  CART_COOKIE_MAX_AGE,
  GUEST_SESSION_COOKIE_MAX_AGE
} from '~/lib/constants'
import { siteConfig } from '~/lib/siteConfig'
import {
  ContactEmailLink,
  ContactLink,
  LegalList,
  LegalPage,
  LegalSection
} from '../legal'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: `How ${siteConfig.name} collects, uses, shares, and protects data from restaurants and their guests.`
}

const secondsPerDay = 60 * 60 * 24
const guestCookieDays = GUEST_SESSION_COOKIE_MAX_AGE / secondsPerDay
const cartCookieDays = CART_COOKIE_MAX_AGE / secondsPerDay

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        This policy explains what {siteConfig.name} collects, why, and what you
        can do about it. It covers three groups of people:
      </p>
      <LegalList>
        <li>
          <strong>Restaurant users</strong>: owners, admins, and staff who sign
          in to run a restaurant.
        </li>
        <li>
          <strong>Guests</strong>: diners who scan a table QR code to browse a
          menu, order, and rate their meal.
        </li>
        <li>
          <strong>Visitors</strong>: anyone who reads this website or sends us a
          message through the contact form.
        </li>
      </LegalList>

      <LegalSection title="1. Information You Give Us">
        <p>
          <strong>Account details.</strong> When you sign in, we store your name
          and email address. When you sign in with Google or GitHub, that
          provider sends us your name, email address, and profile picture. We
          never store a password for you: you sign in with a link we email you
          or with Google or GitHub. You can add a phone number to your profile.
        </p>
        <p>
          <strong>Restaurant details.</strong> To set up a restaurant you give
          us its name, logo, address, business email and phone number, country,
          currency, and timezone. Depending on the country you may add tax
          identifiers such as a GSTIN, PAN, VAT number, or TRN. You also give us
          your menu: categories, items, descriptions, prices, photos, add-ons,
          tax rates, and the service charges and fees you add to orders.
        </p>
        <p>
          <strong>Team details.</strong> When you invite someone to your
          restaurant, we store their email address and the role you chose, and
          we email them an invitation link.
        </p>
        <p>
          <strong>Orders, invoices, and payments.</strong> Every order stores
          the items ordered, any charges added to it, the table, the guest name,
          the phone number or email address the restaurant asks for, and any
          special notes. Invoices add the customer details you confirm,
          including an optional tax number. Every payment or refund you record
          stores the method, the amount, an optional reference such as a
          transaction ID, notes, and the team member who recorded it.
        </p>
        <p>
          <strong>Reviews and feedback.</strong> Guests can rate a completed
          order from 1 to 5 stars and add a comment. Restaurant users can send
          us a star rating and a message about the app.
        </p>
        <p>
          <strong>Support and contact messages.</strong> Support tickets store
          the subject, priority, and every message in the thread. The contact
          form stores your name, email address, optional phone number, subject,
          and message.
        </p>
        <p>
          <strong>AI inputs.</strong> When you import a menu from photos, we
          receive those photos. When you generate a menu theme, we receive the
          description you type. Section 4 explains how we process them.
        </p>
      </LegalSection>

      <LegalSection title="2. Information We Collect Automatically">
        <p>
          <strong>Sign-in sessions.</strong> Each time a restaurant user signs
          in, we record the IP address and browser used. This lets us detect
          unusual sign-ins and expire old sessions.
        </p>
        <p>
          <strong>Request logs.</strong> We keep operational logs of requests to
          the platform. A log entry records what was requested, which account
          made the request, how long it took, and whether it succeeded. We use
          these logs to diagnose problems and investigate abuse.
        </p>
        <p>
          <strong>Cookies.</strong> We set the cookies the platform needs to
          work and none for advertising:
        </p>
        <LegalList>
          <li>A sign-in cookie that keeps restaurant users signed in.</li>
          <li>
            A guest cookie that lets a guest see their own orders and ratings on
            the menu. We set it when a guest places their first order, and it
            lasts up to {guestCookieDays} days.
          </li>
          <li>
            A cart cookie that keeps a guest&apos;s cart for one table. It lasts{' '}
            {cartCookieDays} day.
          </li>
          <li>
            Preference cookies and browser storage that remember your light or
            dark mode, sidebar layout, and keyboard shortcut choice.
          </li>
          <li>
            A consent cookie that remembers your analytics choice for{' '}
            {ANALYTICS_CONSENT_MONTHS} months.
          </li>
        </LegalList>
        <p>
          <strong>Analytics.</strong> We ask on our website and help pages
          whether you accept Google Analytics cookies. They stay off unless you
          select <strong>Accept</strong>, and they last up to 2 years. If you
          accept, they show us:
        </p>
        <LegalList>
          <li>Which of these pages people visit</li>
          <li>How far people scroll</li>
          <li>Which files people download</li>
          <li>Whether people play our product video</li>
          <li>Whether people send the contact form</li>
        </LegalList>
        <p>Google also receives:</p>
        <LegalList>
          <li>Your IP address, which it uses to estimate your location</li>
          <li>The page you came from</li>
          <li>Any campaign tags in the link you followed</li>
          <li>Your device and browser type</li>
        </LegalList>
        <p>
          We do not measure the guest menu, the restaurant dashboard, or sign-in
          pages. We do not send Google your name, email address, orders, or
          restaurant details. To change your choice, select{' '}
          <strong>Cookie Settings</strong> in the website footer or the help
          page menu. If you reject analytics after accepting, we delete the
          cookies.
        </p>
      </LegalSection>

      <LegalSection title="3. How We Use Information">
        <p>We use the information above to:</p>
        <LegalList>
          <li>Sign you in and keep your account secure</li>
          <li>
            Show menus to guests and deliver their orders to the restaurant
          </li>
          <li>
            Create invoices, record payments and refunds, and build the
            dashboard and reports a restaurant sees
          </li>
          <li>Send the emails described in section 6</li>
          <li>Answer support tickets, feedback, and contact form messages</li>
          <li>Apply the limits of the plan a restaurant is on</li>
          <li>
            See which website and help pages people use, if you accept analytics
          </li>
          <li>Diagnose faults, prevent abuse, and improve the platform</li>
          <li>Meet legal obligations</li>
        </LegalList>
        <p>We do not sell personal information and we do not show ads.</p>
      </LegalSection>

      <LegalSection title="4. AI Features">
        <p>
          Two features use an AI model run by Google. Menu import sends the menu
          photos you upload to the model and returns a list of items, prices,
          and categories for you to review. Theme generation sends the
          description you type and returns a color palette.
        </p>
        <p>
          We send only the photos or the description you submit for that
          request. We do not send your account details, guest data, orders, or
          invoices. Both features have a daily cap per account or restaurant,
          and the app tells you when you reach it.
        </p>
        <p>
          This section covers the AI features built into the platform. Section 5
          covers AI tools you connect yourself, such as ChatGPT or Claude.
        </p>
      </LegalSection>

      <LegalSection title="5. Who Can See Your Information">
        <p>
          <strong>Your restaurant&apos;s team.</strong> Owners and admins of a
          restaurant see everything in it: menu, orders, invoices, payments,
          guest details, reviews, and restaurant support tickets. Staff see
          orders, tables, live sessions, and payments but not money totals on
          the dashboard. When you leave a restaurant, the records of what you
          did there stay with the restaurant.
        </p>
        <p>
          <strong>Guests.</strong> Anyone with a restaurant&apos;s menu link can
          see its name, logo, menu, and menu photos. Only the restaurant&apos;s
          team sees guest names, phone numbers, and ratings. Other guests never
          do.
        </p>
        <p>
          <strong>Our support team.</strong> To answer a ticket, our team can
          view a restaurant&apos;s plan, settings, and records, and can open
          your account the way you see it. We do this only to resolve support
          requests, enforce our terms, or investigate abuse.
        </p>
        <p>
          <strong>Service providers.</strong> We use providers to host the
          platform and its database, store uploaded files, and deliver email.
          Providers also run the AI features, offer sign-in with Google and
          GitHub, and measure website visits if you accept analytics. Each
          provider receives only what it needs for its task and may not use it
          for anything else.
        </p>
        <p>
          <strong>AI tools you connect.</strong> An owner or admin can connect
          an AI tool such as ChatGPT or Claude to read their restaurants&apos;
          reports, orders, invoices, menu, reviews, and team, including guest
          names, phone numbers, and emails. The tool can only read: it cannot
          change anything. Its provider receives what the tool reads and handles
          it under its own terms and privacy policy, not this one. You can
          disconnect a tool at any time from your profile.
        </p>
        <p>
          <strong>Legal reasons.</strong> We disclose information when the law
          requires it, to protect the rights and safety of restaurants, guests,
          or the public, or as part of a merger or sale of the business. We
          notify you before your data becomes subject to a different privacy
          policy.
        </p>
      </LegalSection>

      <LegalSection title="6. Emails We Send">
        <p>We email restaurant users to:</p>
        <LegalList>
          <li>Welcome you when your account is created</li>
          <li>Deliver a sign-in link when you ask for one</li>
          <li>Invite you to a restaurant on behalf of its owner or admin</li>
          <li>Reply to contact form messages</li>
          <li>Tell you about changes to your plan or these policies</li>
        </LegalList>
        <p>
          We do not send marketing email, and we do not email guests. We keep a
          guest&apos;s email address only so the restaurant can put it on an
          invoice.
        </p>
      </LegalSection>

      <LegalSection title="7. Guests and Restaurants">
        <p>
          A restaurant decides what to do with the guest data it collects
          through {siteConfig.name}, such as contacting a guest about an order.
          We store and process that data on the restaurant&apos;s behalf and
          under its instructions.
        </p>
        <p>
          If you are a guest and want your details corrected or removed, ask the
          restaurant you ordered from. If you cannot reach the restaurant,{' '}
          <ContactLink /> and we will pass on your request.
        </p>
      </LegalSection>

      <LegalSection title="8. How Long We Keep Information">
        <LegalList>
          <li>
            <strong>Restaurant records</strong> stay as long as the restaurant
            exists. When the owner deletes a restaurant, we delete its menu,
            tables, orders, invoices, payments, reviews, uploaded files, and
            settings.
          </li>
          <li>
            <strong>Account details</strong> stay as long as your account
            exists. To delete your account, transfer or delete the restaurants
            you own and then <ContactLink />.
          </li>
          <li>
            <strong>Invitations</strong> expire 7 days after we send them.
          </li>
          <li>
            <strong>Sign-in sessions</strong> expire on their own and end when
            you sign out.
          </li>
          <li>
            <strong>Analytics data</strong> tied to your browser stays with
            Google for up to 14 months after your last visit.
          </li>
          <li>
            <strong>AI tool connections</strong> stay until you disconnect the
            tool. A connected tool stays signed in for up to 30 days without
            use, then has to ask for access again.
          </li>
          <li>
            We delete <strong>uploaded photos and logos</strong> when you
            replace them or delete the item or restaurant they belong to.
          </li>
          <li>
            <strong>Support tickets, feedback, and contact messages</strong>{' '}
            stay so we can follow up and keep a record of what we agreed.
          </li>
        </LegalList>
        <p>
          We keep information longer when the law requires it, for example tax
          records, or when we need it to resolve a dispute.
        </p>
      </LegalSection>

      <LegalSection title="9. Security">
        <p>
          Every connection to {siteConfig.name} is encrypted. Access inside a
          restaurant follows the role each team member has. Sign-in links expire
          after one use and we store no passwords. Our team&apos;s access to
          customer data is limited to what support and operations need.
        </p>
        <p>
          Keep your email account secure. Anyone who can read your email can
          request a sign-in link for your account. Remove team members from a
          restaurant as soon as they leave.
        </p>
      </LegalSection>

      <LegalSection title="10. Where Your Information Is Stored">
        <p>
          We store and process information on servers run by our hosting and
          analytics providers, which may be outside the country you or your
          restaurant are in. By using {siteConfig.name} you agree to this
          transfer.
        </p>
      </LegalSection>

      <LegalSection title="11. Your Rights">
        <p>
          Depending on where you live, you may have the right to access,
          correct, export, delete, or restrict the use of your personal data,
          and to object to how we process it. You can update your name from your
          profile page and every restaurant detail from its settings page. For
          anything else, <ContactLink /> and we will respond within 30 days.
        </p>
      </LegalSection>

      <LegalSection title="12. Children">
        <p>
          {siteConfig.name} accounts are for people aged 18 or over who run or
          work at a restaurant. We do not knowingly collect account data from
          anyone under 18. Guest ordering collects only what the restaurant
          needs to serve the table.
        </p>
      </LegalSection>

      <LegalSection title="13. Changes to This Policy">
        <p>
          We may update this policy as the platform changes. We post every
          version on this page with its date. If a change reduces your rights,
          we email restaurant owners before it takes effect.
        </p>
      </LegalSection>

      <LegalSection title="14. Contact Us">
        <p>
          If you have a question about this policy or our data practices,{' '}
          <ContactLink />. You can also write to <ContactEmailLink />.
        </p>
      </LegalSection>
    </LegalPage>
  )
}
