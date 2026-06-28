/**
 * Mock course data for the platform UI.
 * Centralized mock data — do not scatter mock data elsewhere.
 */

export interface MockCourse {
  id: string;
  title: string;
  description: string;
  category: string;
  categoryIcon: string;
  instructor: { name: string; title: string; avatar: string };
  rating: number;
  reviewCount: number;
  studentCount: number;
  duration: string;
  lessons: number;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  price: number;
  originalPrice?: number;
  image: string;
  tags: string[];
  badge?: string;
  lastUpdated: string;
  language: string;
  learningGoals: string[];
  requirements: string[];
  chapters: MockChapter[];
}

export interface MockChapter {
  id: string;
  title: string;
  duration: string;
  lessons: { id: string; title: string; duration: string; type: 'video' | 'quiz' | 'reading' }[];
}

export interface MockTestimonial {
  id: string;
  name: string;
  role: string;
  avatar: string;
  text: string;
  rating: number;
}

export interface MockInstructor {
  id: string;
  name: string;
  title: string;
  avatar: string;
  students: number;
  courses: number;
  rating: number;
}

export const MOCK_CATEGORIES = [
  { id: 'ai', label: 'AI & Machine Learning', icon: 'ai', count: 24, color: '#e94560' },
  { id: 'programming', label: 'Programming', icon: 'programming', count: 36, color: '#3b82f6' },
  { id: 'data-science', label: 'Data Science', icon: 'data-science', count: 18, color: '#22c55e' },
  { id: 'design', label: 'Design & UX', icon: 'design', count: 15, color: '#f5a623' },
  { id: 'business', label: 'Business', icon: 'business', count: 21, color: '#8b5cf6' },
  { id: 'language', label: 'Languages', icon: 'language', count: 12, color: '#06b6d4' },
  { id: 'math', label: 'Mathematics', icon: 'math', count: 9, color: '#ec4899' },
  { id: 'science', label: 'Natural Sciences', icon: 'science', count: 14, color: '#14b8a6' },
];

const COURSE_IMAGES = [
  '/images/home-slides/agent-collaboration.jpg',
  '/images/home-slides/classroom-scene.jpg',
  '/images/home-slides/interactive-quiz.jpg',
  '/images/home-slides/whiteboard-session.jpg',
  '/images/home-slides/deep-discussion.jpg',
  '/images/home-slides/pbl-workshop.jpg',
];

export const MOCK_COURSES: MockCourse[] = [
  {
    id: 'transformer-architecture',
    title: 'Transformer Architecture: From Attention to Production',
    description: 'Master the Transformer architecture from scratch. Build, train, and deploy attention-based models for NLP and beyond.',
    category: 'ai',
    categoryIcon: 'ai',
    instructor: { name: 'Dr. Sarah Chen', title: 'AI Research Lead', avatar: 'SC' },
    rating: 4.9,
    reviewCount: 2847,
    studentCount: 18420,
    duration: '42h',
    lessons: 68,
    level: 'Advanced',
    price: 89.99,
    originalPrice: 149.99,
    image: COURSE_IMAGES[0],
    tags: ['Transformer', 'NLP', 'Deep Learning'],
    badge: 'Bestseller',
    lastUpdated: '2026-06',
    language: 'English',
    learningGoals: [
      'Understand self-attention and multi-head attention mechanisms',
      'Build a Transformer model from scratch in PyTorch',
      'Fine-tune pre-trained models for downstream tasks',
      'Deploy Transformer models in production environments',
    ],
    requirements: ['Basic Python programming', 'Linear algebra fundamentals', 'Basic machine learning concepts'],
    chapters: [
      {
        id: 'ch1',
        title: 'Foundations of Attention',
        duration: '6h 30m',
        lessons: [
          { id: 'l1', title: 'Introduction to Sequence Models', duration: '18m', type: 'video' },
          { id: 'l2', title: 'The Attention Mechanism', duration: '24m', type: 'video' },
          { id: 'l3', title: 'Quiz: Attention Basics', duration: '15m', type: 'quiz' },
          { id: 'l4', title: 'Multi-Head Attention', duration: '22m', type: 'video' },
        ],
      },
      {
        id: 'ch2',
        title: 'Building a Transformer',
        duration: '8h 15m',
        lessons: [
          { id: 'l5', title: 'Encoder Architecture', duration: '28m', type: 'video' },
          { id: 'l6', title: 'Decoder Architecture', duration: '32m', type: 'video' },
          { id: 'l7', title: 'Positional Encoding', duration: '20m', type: 'reading' },
          { id: 'l8', title: 'Hands-on: Code a Transformer', duration: '45m', type: 'video' },
        ],
      },
      {
        id: 'ch3',
        title: 'Training & Fine-tuning',
        duration: '7h 45m',
        lessons: [
          { id: 'l9', title: 'Training Strategies', duration: '25m', type: 'video' },
          { id: 'l10', title: 'Transfer Learning', duration: '30m', type: 'video' },
          { id: 'l11', title: 'Fine-tuning BERT & GPT', duration: '38m', type: 'video' },
        ],
      },
    ],
  },
  {
    id: 'diffusion-models',
    title: 'Diffusion Models: Theory and Creative Applications',
    description: 'Explore the mathematics and implementation of diffusion models. Create stunning AI-generated images and videos.',
    category: 'ai',
    categoryIcon: 'ai',
    instructor: { name: 'Prof. James Liu', title: 'Generative AI Specialist', avatar: 'JL' },
    rating: 4.8,
    reviewCount: 1923,
    studentCount: 12850,
    duration: '36h',
    lessons: 54,
    level: 'Intermediate',
    price: 79.99,
    originalPrice: 129.99,
    image: COURSE_IMAGES[1],
    tags: ['Diffusion', 'Generative AI', 'Image Generation'],
    badge: 'New',
    lastUpdated: '2026-05',
    language: 'English',
    learningGoals: [
      'Understand the mathematical foundations of diffusion processes',
      'Implement DDPM and DDIM from scratch',
      'Train custom diffusion models for image generation',
      'Apply ControlNet and LoRA for controlled generation',
    ],
    requirements: ['Python programming', 'Basic deep learning', 'Calculus and probability'],
    chapters: [
      {
        id: 'ch1',
        title: 'Diffusion Fundamentals',
        duration: '5h',
        lessons: [
          { id: 'l1', title: 'What are Diffusion Models?', duration: '20m', type: 'video' },
          { id: 'l2', title: 'Forward & Reverse Process', duration: '28m', type: 'video' },
          { id: 'l3', title: 'Noise Schedules', duration: '18m', type: 'video' },
        ],
      },
      {
        id: 'ch2',
        title: 'Implementation Deep Dive',
        duration: '8h',
        lessons: [
          { id: 'l4', title: 'U-Net Architecture', duration: '35m', type: 'video' },
          { id: 'l5', title: 'Training Loop', duration: '40m', type: 'video' },
          { id: 'l6', title: 'Sampling Strategies', duration: '25m', type: 'reading' },
        ],
      },
    ],
  },
  {
    id: 'ai-safety-alignment',
    title: 'AI Safety & Alignment: Building Responsible AI Systems',
    description: 'Learn the critical techniques for making AI systems safe, aligned, and beneficial for society.',
    category: 'ai',
    categoryIcon: 'ai',
    instructor: { name: 'Dr. Maya Patel', title: 'AI Safety Researcher', avatar: 'MP' },
    rating: 4.7,
    reviewCount: 987,
    studentCount: 6540,
    duration: '28h',
    lessons: 42,
    level: 'Intermediate',
    price: 69.99,
    image: COURSE_IMAGES[2],
    tags: ['AI Safety', 'Alignment', 'RLHF'],
    lastUpdated: '2026-04',
    language: 'English',
    learningGoals: [
      'Understand key AI safety challenges',
      'Implement RLHF and constitutional AI',
      'Design evaluation frameworks for AI safety',
      'Apply red-teaming techniques',
    ],
    requirements: ['Machine learning basics', 'Python programming'],
    chapters: [
      {
        id: 'ch1',
        title: 'Introduction to AI Safety',
        duration: '4h',
        lessons: [
          { id: 'l1', title: 'The Alignment Problem', duration: '22m', type: 'video' },
          { id: 'l2', title: 'Current Safety Approaches', duration: '26m', type: 'video' },
        ],
      },
    ],
  },
  {
    id: 'fullstack-nextjs',
    title: 'Full-Stack Web Development with Next.js 16',
    description: 'Build production-ready web applications with Next.js 16, React 19, and modern tooling.',
    category: 'programming',
    categoryIcon: 'programming',
    instructor: { name: 'Alex Rivera', title: 'Senior Web Engineer', avatar: 'AR' },
    rating: 4.8,
    reviewCount: 3456,
    studentCount: 24100,
    duration: '48h',
    lessons: 72,
    level: 'Beginner',
    price: 59.99,
    originalPrice: 99.99,
    image: COURSE_IMAGES[3],
    tags: ['Next.js', 'React', 'TypeScript'],
    badge: 'Bestseller',
    lastUpdated: '2026-06',
    language: 'English',
    learningGoals: [
      'Master Next.js App Router',
      'Build full-stack applications with React 19',
      'Implement authentication and authorization',
      'Deploy and optimize for production',
    ],
    requirements: ['Basic HTML/CSS/JavaScript'],
    chapters: [
      {
        id: 'ch1',
        title: 'Getting Started',
        duration: '3h',
        lessons: [
          { id: 'l1', title: 'Project Setup', duration: '15m', type: 'video' },
          { id: 'l2', title: 'App Router Basics', duration: '28m', type: 'video' },
        ],
      },
    ],
  },
  {
    id: 'python-data-analysis',
    title: 'Python for Data Analysis & Visualization',
    description: 'Master pandas, NumPy, and matplotlib. Transform raw data into compelling visual stories.',
    category: 'data-science',
    categoryIcon: 'data-science',
    instructor: { name: 'Dr. Emily Zhang', title: 'Data Science Lead', avatar: 'EZ' },
    rating: 4.6,
    reviewCount: 2100,
    studentCount: 15200,
    duration: '32h',
    lessons: 48,
    level: 'Beginner',
    price: 49.99,
    originalPrice: 89.99,
    image: COURSE_IMAGES[4],
    tags: ['Python', 'Pandas', 'Visualization'],
    lastUpdated: '2026-03',
    language: 'English',
    learningGoals: [
      'Master pandas for data manipulation',
      'Create publication-quality visualizations',
      'Perform statistical analysis',
      'Build data pipelines',
    ],
    requirements: ['No prior programming experience needed'],
    chapters: [
      {
        id: 'ch1',
        title: 'Python Foundations',
        duration: '5h',
        lessons: [
          { id: 'l1', title: 'Python Basics Refresher', duration: '30m', type: 'video' },
          { id: 'l2', title: 'Working with Data Structures', duration: '25m', type: 'video' },
        ],
      },
    ],
  },
  {
    id: 'ux-design-systems',
    title: 'Design Systems: Building Scalable UI Libraries',
    description: 'Create comprehensive design systems that bridge design and engineering. From tokens to components.',
    category: 'design',
    categoryIcon: 'design',
    instructor: { name: 'Nina Kowalski', title: 'Design Systems Lead', avatar: 'NK' },
    rating: 4.7,
    reviewCount: 1340,
    studentCount: 8900,
    duration: '24h',
    lessons: 36,
    level: 'Intermediate',
    price: 69.99,
    image: COURSE_IMAGES[5],
    tags: ['Design Systems', 'Figma', 'Components'],
    badge: 'Popular',
    lastUpdated: '2026-05',
    language: 'English',
    learningGoals: [
      'Define design tokens and variables',
      'Build reusable component libraries',
      'Create documentation sites',
      'Bridge design and development workflows',
    ],
    requirements: ['Basic HTML/CSS', 'Familiarity with Figma'],
    chapters: [
      {
        id: 'ch1',
        title: 'Design Token Foundations',
        duration: '4h',
        lessons: [
          { id: 'l1', title: 'Color Systems', duration: '22m', type: 'video' },
          { id: 'l2', title: 'Typography Scale', duration: '18m', type: 'video' },
        ],
      },
    ],
  },
  {
    id: 'llm-engineering',
    title: 'LLM Engineering: Build Production AI Applications',
    description: 'Design, build, and deploy LLM-powered applications. RAG, agents, fine-tuning, and evaluation.',
    category: 'ai',
    categoryIcon: 'ai',
    instructor: { name: 'Dr. Sarah Chen', title: 'AI Research Lead', avatar: 'SC' },
    rating: 4.9,
    reviewCount: 1567,
    studentCount: 11200,
    duration: '38h',
    lessons: 56,
    level: 'Advanced',
    price: 99.99,
    originalPrice: 179.99,
    image: COURSE_IMAGES[0],
    tags: ['LLM', 'RAG', 'Agents'],
    badge: 'Hot',
    lastUpdated: '2026-06',
    language: 'English',
    learningGoals: [
      'Build RAG systems with vector databases',
      'Design multi-agent architectures',
      'Implement LLM evaluation pipelines',
      'Optimize inference for production',
    ],
    requirements: ['Python', 'Basic ML concepts', 'API development'],
    chapters: [
      {
        id: 'ch1',
        title: 'LLM Fundamentals',
        duration: '5h',
        lessons: [
          { id: 'l1', title: 'How LLMs Work', duration: '25m', type: 'video' },
          { id: 'l2', title: 'Prompt Engineering', duration: '30m', type: 'video' },
        ],
      },
    ],
  },
  {
    id: 'reactive-programming',
    title: 'Advanced React Patterns & Performance',
    description: 'Master advanced React patterns, optimize rendering, and build high-performance UIs.',
    category: 'programming',
    categoryIcon: 'programming',
    instructor: { name: 'Alex Rivera', title: 'Senior Web Engineer', avatar: 'AR' },
    rating: 4.5,
    reviewCount: 890,
    studentCount: 7600,
    duration: '22h',
    lessons: 34,
    level: 'Advanced',
    price: 59.99,
    image: COURSE_IMAGES[3],
    tags: ['React', 'Performance', 'Patterns'],
    lastUpdated: '2026-04',
    language: 'English',
    learningGoals: [
      'Master compound component patterns',
      'Optimize React rendering performance',
      'Build accessible component libraries',
      'Implement advanced state management',
    ],
    requirements: ['Solid React fundamentals', 'TypeScript basics'],
    chapters: [
      {
        id: 'ch1',
        title: 'Advanced Patterns',
        duration: '6h',
        lessons: [
          { id: 'l1', title: 'Compound Components', duration: '28m', type: 'video' },
          { id: 'l2', title: 'Render Props & HOCs', duration: '24m', type: 'video' },
        ],
      },
    ],
  },
];

export const MOCK_TESTIMONIALS: MockTestimonial[] = [
  {
    id: 't1',
    name: 'Li Wei',
    role: 'ML Engineer at ByteDance',
    avatar: 'LW',
    text: 'The Transformer course completely transformed my understanding of attention mechanisms. The hands-on projects gave me the confidence to implement production models at work.',
    rating: 5,
  },
  {
    id: 't2',
    name: 'Maria Garcia',
    role: 'Full-Stack Developer',
    avatar: 'MG',
    text: 'MyMAIC\'s AI classroom approach is unlike anything else. The multi-agent system creates an immersive learning experience that feels like having a personal tutor.',
    rating: 5,
  },
  {
    id: 't3',
    name: 'David Kim',
    role: 'Data Scientist at Google',
    avatar: 'DK',
    text: 'The data science curriculum is comprehensive and up-to-date. The interactive quizzes and PBL workshops made complex concepts click in ways textbooks never could.',
    rating: 5,
  },
];

export const MOCK_INSTRUCTORS: MockInstructor[] = [
  { id: 'i1', name: 'Dr. Sarah Chen', title: 'AI Research Lead, ex-OpenAI', avatar: 'SC', students: 29600, courses: 4, rating: 4.9 },
  { id: 'i2', name: 'Prof. James Liu', title: 'Generative AI Specialist', avatar: 'JL', students: 12850, courses: 2, rating: 4.8 },
  { id: 'i3', name: 'Alex Rivera', title: 'Senior Web Engineer', avatar: 'AR', students: 31700, courses: 5, rating: 4.7 },
  { id: 'i4', name: 'Dr. Emily Zhang', title: 'Data Science Lead', avatar: 'EZ', students: 15200, courses: 3, rating: 4.6 },
];

export const MOCK_LEARNING_PATHS = [
  { id: 'lp1', step: 'Path 1', title: 'AI Engineer', desc: 'Master AI from foundations to production deployment.', courses: 5, hours: 120 },
  { id: 'lp2', step: 'Path 2', title: 'Full-Stack Developer', desc: 'Build modern web apps with cutting-edge frameworks.', courses: 4, hours: 96 },
  { id: 'lp3', step: 'Path 3', title: 'Data Scientist', desc: 'From data wrangling to ML models and insights.', courses: 4, hours: 88 },
];

export const FAQ_DATA = [
  {
    q: 'What makes MyMAIC different from other platforms?',
    a: 'MyMAIC uses a unique multi-agent AI classroom system where you learn through interactive sessions with AI teachers, curious students, and assistants. Each classroom is dynamically generated based on your learning goals.',
  },
  {
    q: 'Do I need prior experience to start?',
    a: 'Our courses range from beginner to advanced. Each course lists its prerequisites. Many of our introductory courses require no prior experience.',
  },
  {
    q: 'How does the AI classroom work?',
    a: 'Our AI classroom features multiple AI agents — a teacher, curious students, and assistants — that collaborate to create an engaging learning experience. You can ask questions, participate in discussions, and learn at your own pace.',
  },
  {
    q: 'Can I get a certificate?',
    a: 'Yes! Upon completing a course, you receive a verifiable certificate that you can share on LinkedIn and include in your resume.',
  },
  {
    q: 'What is the refund policy?',
    a: 'We offer a 30-day money-back guarantee on all courses. If you\'re not satisfied, contact us for a full refund.',
  },
];
