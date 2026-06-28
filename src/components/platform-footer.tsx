'use client';

import Link from 'next/link';
import { Github, MessageCircle, Radio, Youtube } from 'lucide-react';

interface PlatformFooterProps {
  locale?: 'zh-CN' | 'en-US' | 'es-ES';
}

const FOOTER_COPY: Record<string, {
  desc: string; courses: string; platform: string; support: string;
  allCourses: string; learningPaths: string; certificates: string; instructors: string;
  about: string; blog: string; careers: string; press: string;
  help: string; contact: string; faq: string; community: string;
  rights: string; privacy: string; terms: string; cookies: string;
}> = {
  'zh-CN': {
    desc: 'AI 原生互动教学平台，通过多智能体课堂系统，为你提供沉浸式学习体验。',
    courses: '课程', platform: '平台', support: '支持',
    allCourses: '全部课程', learningPaths: '学习路径', certificates: '证书', instructors: '讲师',
    about: '关于我们', blog: '博客', careers: '招聘', press: '新闻',
    help: '帮助中心', contact: '联系我们', faq: '常见问题', community: '社区',
    rights: '保留所有权利。', privacy: '隐私政策', terms: '使用条款', cookies: 'Cookie 设置',
  },
  'en-US': {
    desc: 'AI-native interactive teaching platform with multi-agent classrooms for immersive learning.',
    courses: 'Courses', platform: 'Platform', support: 'Support',
    allCourses: 'All Courses', learningPaths: 'Learning Paths', certificates: 'Certificates', instructors: 'Instructors',
    about: 'About Us', blog: 'Blog', careers: 'Careers', press: 'Press',
    help: 'Help Center', contact: 'Contact Us', faq: 'FAQ', community: 'Community',
    rights: 'All rights reserved.', privacy: 'Privacy Policy', terms: 'Terms of Service', cookies: 'Cookie Settings',
  },
  'es-ES': {
    desc: 'Plataforma de enseñanza interactiva con IA y aulas multi-agente para un aprendizaje inmersivo.',
    courses: 'Cursos', platform: 'Plataforma', support: 'Soporte',
    allCourses: 'Todos los cursos', learningPaths: 'Rutas', certificates: 'Certificados', instructors: 'Instructores',
    about: 'Nosotros', blog: 'Blog', careers: 'Empleo', press: 'Prensa',
    help: 'Ayuda', contact: 'Contacto', faq: 'FAQ', community: 'Comunidad',
    rights: 'Todos los derechos reservados.', privacy: 'Privacidad', terms: 'Terminos', cookies: 'Cookies',
  },
};

export function PlatformFooter({ locale = 'en-US' }: PlatformFooterProps) {
  const copy = FOOTER_COPY[locale] ?? FOOTER_COPY['en-US'];

  return (
    <footer className="plat-footer">
      <div className="plat-footer__inner">
        <div className="plat-footer__grid">
          {/* Brand column */}
          <div className="plat-footer__brand">
            <div className="plat-footer__brand-mark">
              <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', textDecoration: 'none' }}>
                <span className="plat-footer__brand-icon">M</span>
                <span className="plat-footer__brand-name">MyMAIC</span>
              </Link>
            </div>
            <p className="plat-footer__desc">{copy.desc}</p>
            <div className="plat-footer__social">
              <a href="#" className="plat-footer__social-link" aria-label="Updates"><Radio size={16} /></a>
              <a href="#" className="plat-footer__social-link" aria-label="GitHub"><Github size={16} /></a>
              <a href="#" className="plat-footer__social-link" aria-label="YouTube"><Youtube size={16} /></a>
              <a href="#" className="plat-footer__social-link" aria-label="Community"><MessageCircle size={16} /></a>
            </div>
          </div>

          {/* Courses */}
          <div className="plat-footer__column">
            <h4 className="plat-footer__column-title">{copy.courses}</h4>
            <ul className="plat-footer__links">
              <li><Link href="/explore" className="plat-footer__link">{copy.allCourses}</Link></li>
              <li><Link href="/explore" className="plat-footer__link">{copy.learningPaths}</Link></li>
              <li><Link href="/explore" className="plat-footer__link">{copy.certificates}</Link></li>
              <li><Link href="/explore" className="plat-footer__link">{copy.instructors}</Link></li>
            </ul>
          </div>

          {/* Platform */}
          <div className="plat-footer__column">
            <h4 className="plat-footer__column-title">{copy.platform}</h4>
            <ul className="plat-footer__links">
              <li><Link href="/" className="plat-footer__link">{copy.about}</Link></li>
              <li><a href="#" className="plat-footer__link">{copy.blog}</a></li>
              <li><a href="#" className="plat-footer__link">{copy.careers}</a></li>
              <li><a href="#" className="plat-footer__link">{copy.press}</a></li>
            </ul>
          </div>

          {/* Support */}
          <div className="plat-footer__column">
            <h4 className="plat-footer__column-title">{copy.support}</h4>
            <ul className="plat-footer__links">
              <li><a href="#" className="plat-footer__link">{copy.help}</a></li>
              <li><a href="#" className="plat-footer__link">{copy.contact}</a></li>
              <li><Link href="/pricing" className="plat-footer__link">{copy.faq}</Link></li>
              <li><a href="#" className="plat-footer__link">{copy.community}</a></li>
            </ul>
          </div>
        </div>

        <div className="plat-footer__bottom">
          <span>Copyright {new Date().getFullYear()} MyMAIC. {copy.rights}</span>
          <ul className="plat-footer__bottom-links">
            <li><a href="#" className="plat-footer__bottom-link">{copy.privacy}</a></li>
            <li><a href="#" className="plat-footer__bottom-link">{copy.terms}</a></li>
            <li><a href="#" className="plat-footer__bottom-link">{copy.cookies}</a></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
