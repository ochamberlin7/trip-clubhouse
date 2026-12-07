// Terms of use and privacy policy text. One source for the /terms and /privacy
// pages so the wording lives in one place and the pages stay plain renderers.
// Each document: { title, updated, intro, sections: [{ heading, body: [paragraph | { list: [...] }] }] }.
// When the wording changes, bump LEGAL_UPDATED.

export const LEGAL_UPDATED = 'Dec 6, 2026'

export const TERMS = {
  title: 'Terms of use',
  updated: LEGAL_UPDATED,
  intro: 'These terms cover your use of Trip Clubhouse, the app for running golf trips: schedules, pairings, tee times, live scoring, standings, stats and Trash talk. By creating an account or using the app, you agree to them. If you don\'t agree, please don\'t use the app.',
  sections: [
    {
      heading: 'Who we are',
      body: [
        'Trip Clubhouse is an independent app run by its developer ("we", "us"). It is not affiliated with any golf course, the USGA, the R&A or any handicap service.',
      ],
    },
    {
      heading: 'Testing period',
      body: [
        'Trip Clubhouse is in an early test. Features may change, move or be removed, and the app may be unavailable at times. We may need to reset or correct data while we fix problems. We will try to tell you first when that affects your trips.',
      ],
    },
    {
      heading: 'Your account',
      body: [
        'You must be at least 18 years old to create an account. Give a real name and an email you can reach. Keep your password to yourself; you are responsible for what happens under your account.',
        'You can delete your account at any time from Profile. The privacy policy explains what is removed and what stays with your group\'s trip history.',
      ],
    },
    {
      heading: 'Trips, groups and commissioners',
      body: [
        'Each trip has one or more commissioners who set it up: players, teams, rounds, courses, tee times, allowances and rules. Commissioners can change those settings and remove players. The other players in your trip and group can see your name, photo, handicap, scores, stats and anything you post in Trash talk.',
      ],
    },
    {
      heading: 'Scores, handicaps and standings',
      body: [
        'Course handicaps, shots, points, standings, stats and awards are calculated from what players enter and from course data we get from third parties. They are for fun among friends. They are not an official handicap record and are not posted to any handicap service. We do our best to get the math right but can\'t promise every number is correct; your group decides any dispute.',
      ],
    },
    {
      heading: 'Money and side games',
      body: [
        'The app can show a purse or other amounts your group agrees on. Trip Clubhouse only does the arithmetic. It does not hold, collect, send or pay out money, and it is not a gambling or betting service. Any money that changes hands is between the players, and you are responsible for following the laws where you play.',
      ],
    },
    {
      heading: 'What you post',
      body: [
        'You own what you post: messages, photos, scores and scorecard pictures. You give us permission to store it, show it to the people in your trip and group, and process it to run the app (for example, reading a scorecard photo to fill in scores).',
        'Trash talk is part of the fun, but don\'t post anything illegal, threatening, hateful, sexually explicit or that shares someone else\'s private information. Don\'t upload anything you don\'t have the right to share. We may remove content or suspend an account that breaks these terms.',
      ],
    },
    {
      heading: 'Using the app fairly',
      body: [
        'Don\'t try to get into other people\'s accounts or trips, interfere with how the app runs, scrape it, or use it to send spam. Don\'t copy, resell or reverse engineer the app.',
      ],
    },
    {
      heading: 'Third-party services',
      body: [
        'The app relies on outside services for hosting, sign-in, email, notifications, course data, weather and scorecard reading. They are listed in the privacy policy. We aren\'t responsible for their availability or accuracy, including course ratings, slopes, tee times and forecasts.',
      ],
    },
    {
      heading: 'No warranty',
      body: [
        'The app is provided as is and as available, without warranties of any kind, to the fullest extent the law allows. We don\'t promise that it will be uninterrupted, error free or that data will never be lost.',
      ],
    },
    {
      heading: 'Limit of liability',
      body: [
        'To the fullest extent the law allows, we are not liable for indirect, incidental or consequential losses, lost data, lost bets or wagers, or disputes between players. Our total liability for any claim about the app is limited to the amount you paid us to use it in the past 12 months, which during the test is zero.',
        'You play golf, travel and settle up with your friends at your own risk. The app has nothing to do with course safety, travel or lodging.',
      ],
    },
    {
      heading: 'Ending your use',
      body: [
        'You can stop using the app and delete your account at any time. We may suspend or end access for anyone who breaks these terms, or wind down the app, with notice where we reasonably can.',
      ],
    },
    {
      heading: 'Changes to these terms',
      body: [
        'We may update these terms as the app changes. The date at the top shows the latest version. If a change is significant, we will tell you in the app. Using the app after a change means you accept the new terms.',
      ],
    },
    {
      heading: 'Governing law',
      body: [
        'These terms are governed by the laws of the State of Arizona, United States, without regard to its conflict of law rules.',
      ],
    },
    {
      heading: 'Contact',
      body: [
        'Questions about these terms? Send us a note from Menu, Support.',
      ],
    },
  ],
}

export const PRIVACY = {
  title: 'Privacy policy',
  updated: LEGAL_UPDATED,
  intro: 'This policy explains what Trip Clubhouse collects, why, who can see it, and how to delete it. We collect only what the app needs to run your golf trips. We don\'t sell your information or show ads.',
  sections: [
    {
      heading: 'What we collect',
      body: [
        { list: [
          'Account details: your name, email, password (stored only as a secure hash by our sign-in provider) and, if you add it, your phone number.',
          'Profile: your photo, if you upload one.',
          'Golf details: handicap index, tees, scores, drinks, pairings, teams, tee times and stats for the trips you play.',
          'Trip details: dates, courses, rounds, rules, purse amounts and, if you add them, your flight details.',
          'Messages: what you post in Trash talk and send through Support.',
          'Scorecard photos you take to fill in scores.',
          'Notification settings and the push token your device gives us if you turn notifications on.',
          'Basic technical data our hosting and database providers log, such as IP address, device and browser type, and error reports.',
        ] },
        'We don\'t collect your location, contacts or payment details.',
      ],
    },
    {
      heading: 'How we use it',
      body: [
        { list: [
          'To run your trips: scoring, handicaps, standings, stats, awards, tee times and chat.',
          'To send the notifications you turn on, such as Trash talk alerts, and the emails the app needs to send.',
          'To read scorecard photos and fill in scores.',
          'To answer Support requests, fix problems and improve the app.',
          'To keep the app secure and enforce the terms of use.',
        ] },
      ],
    },
    {
      heading: 'Who can see it',
      body: [
        'The players in your trips and groups can see your name, photo, handicap, scores, stats, pairings, flight details and Trash talk messages. Commissioners may also see the contact details on their trip\'s guest list so they can invite players and match them to their spots. Your trip\'s information is not public.',
      ],
    },
    {
      heading: 'Services we use',
      body: [
        'We share information with these providers only so they can run parts of the app for us:',
        { list: [
          'Supabase: database, sign-in and photo storage.',
          'Netlify: app hosting and server functions.',
          'Anthropic: reads scorecard photos you send to fill in scores. The photo is sent only when you use the scan.',
          'Resend: sends email, such as Support replies and notices.',
          'Your browser\'s push service (Apple, Google or Mozilla): delivers notifications you turn on.',
          'GolfCourseAPI: course names, tees, ratings and slopes. We send course searches, not your personal details.',
          'Open-Meteo: weather forecasts. We send the trip\'s city, not your personal details.',
        ] },
        'We may also disclose information if the law requires it, or to protect the safety of our users.',
      ],
    },
    {
      heading: 'How long we keep it',
      body: [
        'We keep your information while your account is open. When you delete your account from Profile, we remove your login, profile, photo, phone, group memberships, push tokens and your Trash talk messages. On trips that haven\'t started, your spot becomes an open Player TBD.',
        'On trips that have started or are over, your name, handicap, team and scores stay so your group\'s standings, results and history don\'t change. Your email, phone and the link to your account are removed from them. Backups held by our providers are cleared on their normal schedule.',
      ],
    },
    {
      heading: 'Your choices',
      body: [
        { list: [
          'Edit your name, phone, photo and notification settings in Profile.',
          'Turn notifications off in Profile or in your device settings.',
          'Delete your account in Profile.',
          'Ask for a copy of your information, or ask us to correct or delete something, from Menu, Support.',
        ] },
        'Depending on where you live (for example California or the European Union), you may have more rights over your information. Contact us and we will help, whatever your location.',
      ],
    },
    {
      heading: 'Security',
      body: [
        'Your information is sent over encrypted connections and protected by access rules in our database so that only the people in your trips can read it. No system is perfectly secure, so use a password you don\'t use anywhere else.',
      ],
    },
    {
      heading: 'Children',
      body: [
        'Trip Clubhouse is for adults. We don\'t knowingly collect information from anyone under 18. If you think a child has created an account, tell us and we will delete it.',
      ],
    },
    {
      heading: 'Changes to this policy',
      body: [
        'We will update this policy when the app changes what it collects or how it uses it. The date at the top shows the latest version, and we will tell you in the app about significant changes.',
      ],
    },
    {
      heading: 'Contact',
      body: [
        'Questions or requests about your information? Send us a note from Menu, Support.',
      ],
    },
  ],
}
