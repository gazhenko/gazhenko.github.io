// Work history and schooling, shown on the about page. Kept in step with
// linkedin.com/in/gazhenko by hand, newest first. Months are 'YYYY-MM'.

export interface Role {
  title: string;
  start: string;
  // Leave off for a role you still hold.
  end?: string;
  summary?: string;
}

export interface Job {
  org: string;
  place: string;
  roles: Role[];
}

export interface School {
  org: string;
  place: string;
  degree: string;
  start: string;
  end: string;
}

export const experience: Job[] = [
  {
    org: 'NCR Corporation',
    place: 'Atlanta, Georgia',
    roles: [
      { title: 'Enterprise Architect', start: '2023-04' },
      { title: 'Site Reliability Engineering Manager', start: '2019-07' },
      { title: 'DevOps Engineer III', start: '2017-03', end: '2019-07' },
    ],
  },
  {
    org: "Macy's Systems and Technology",
    place: 'Johns Creek, Georgia',
    roles: [
      {
        title: 'Analyst I, eCommerce Systems Engineer',
        start: '2015-06',
        end: '2017-03',
        summary:
          'Built and supported Hadoop and Java application clusters using DevOps practices, across the whole CI/CD lifecycle: provisioning environments, building and deploying code, testing, and automating all of it.',
      },
    ],
  },
  {
    org: 'Georgia Institute of Technology',
    place: 'Atlanta, Georgia',
    roles: [{ title: 'Student Researcher', start: '2014-08', end: '2015-05' }],
  },
  {
    org: 'Ericsson',
    place: 'Plano, Texas',
    roles: [
      {
        title: 'Proof of Concept Lab Intern',
        start: '2014-05',
        end: '2014-08',
        summary:
          'Built proofs of concept in broadband networking, virtualization and cloud computing for research projects, and demonstrated them to visitors in the Ericsson Experience Center.',
      },
    ],
  },
];

export const education: School[] = [
  {
    org: 'Georgia Institute of Technology',
    place: 'Atlanta, Georgia',
    degree: "Bachelor's degree, Computer Science",
    start: '2011',
    end: '2015',
  },
];

const yearOf = (month: string) => month.slice(0, 4);

// "2019 to now", "2017 to 2019", or a single year when it starts and ends in the same one.
export const span = (start: string, end?: string) => {
  const from = yearOf(start);
  const to = end ? yearOf(end) : 'now';
  return from === to ? from : `${from} to ${to}`;
};

export const isCurrent = (job: Job) => job.roles.some((r) => !r.end);

// A job runs from its first role's start to its last role's end, or to now if any role is current.
export const jobSpan = (job: Job) => {
  const start = job.roles.map((r) => r.start).sort()[0];
  const end = isCurrent(job) ? undefined : job.roles.map((r) => r.end as string).sort().at(-1);
  return span(start, end);
};
