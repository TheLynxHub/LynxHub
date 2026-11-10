import {APP_ICON_TRANSPARENT, APP_NAME} from '@lynx_common/consts';
import {useTranslation} from '@lynx_shared/localization';
import {BoltIcon, CodeSquareIcon, Widget5Icon} from '@solar-icons/react/bold-duotone';
import {motion} from 'framer-motion';
import {useMemo} from 'react';

const haloGlowClass =
  'absolute -inset-4 rounded-full bg-gradient-to-tr from-LynxBlue/30 ' +
  'via-LynxPurple/30 to-LynxOrange/30 blur-xl opacity-75';

const logoContainerClass =
  'relative size-22 rounded-3xl bg-surface/90 border border-surface-secondary/80 ' +
  'p-3.5 shadow-xl backdrop-blur-md flex items-center justify-center';

export default function WelcomeHeroGraphic() {
  const {t, locale} = useTranslation();

  const satellites = useMemo(
    () => [
      {
        icon: CodeSquareIcon,
        label: t('welcome.hero.aiTerminal', 'AI & Terminal'),
        color: 'text-blue-500 dark:text-blue-400',
        bg: 'bg-blue-500/10 dark:bg-blue-500/20 border-blue-500/20',
        x: -95,
        y: -35,
        delay: 0.1,
      },
      {
        icon: Widget5Icon,
        label: t('welcome.hero.modularPlugins', 'Modular Plugins'),
        color: 'text-purple-500 dark:text-purple-400',
        bg: 'bg-purple-500/10 dark:bg-purple-500/20 border-purple-500/20',
        x: 95,
        y: -35,
        delay: 0.2,
      },
      {
        icon: BoltIcon,
        label: t('welcome.hero.nativeSpeed', 'Native Speed'),
        color: 'text-amber-500 dark:text-amber-400',
        bg: 'bg-amber-500/10 dark:bg-amber-500/20 border-amber-500/20',
        x: 0,
        y: 65,
        delay: 0.3,
      },
    ],
    [t, locale],
  );

  return (
    <div className="relative size-52 flex items-center justify-center select-none">
      {/* Background Orbit Ring SVG */}
      <svg viewBox="0 0 208 208" className="absolute inset-0 size-full pointer-events-none">
        <defs>
          <linearGradient x1="0%" y1="0%" x2="100%" y2="100%" id="orbit-grad-1">
            <stop offset="0%" stopOpacity="0.5" stopColor="var(--color-LynxBlue)" />
            <stop offset="50%" stopOpacity="0.3" stopColor="var(--color-LynxPurple)" />
            <stop offset="100%" stopOpacity="0.5" stopColor="var(--color-LynxOrange)" />
          </linearGradient>
        </defs>

        {/* Outer orbital track */}
        <motion.circle
          r="78"
          cx="104"
          cy="104"
          fill="none"
          strokeWidth="1.5"
          strokeDasharray="4 8"
          animate={{rotate: 360}}
          stroke="url(#orbit-grad-1)"
          style={{transformOrigin: '104px 104px'}}
          transition={{duration: 40, repeat: Infinity, ease: 'linear'}}
        />

        {/* Inner subtle orbit track */}
        <circle
          r="62"
          cx="104"
          cy="104"
          fill="none"
          strokeWidth="1"
          strokeDasharray="2 4"
          className="stroke-surface-secondary/60"
        />
      </svg>

      {/* Center glowing badge holding LynxHub's App Logo */}
      <motion.div
        animate={{y: [0, -4, 0]}}
        className="relative z-10 flex items-center justify-center"
        transition={{duration: 5, repeat: Infinity, ease: 'easeInOut'}}>
        {/* Pulsing ambient halo behind the logo */}
        <motion.div
          animate={{
            scale: [1, 1.12, 1],
            opacity: [0.6, 0.9, 0.6],
          }}
          className={haloGlowClass}
          transition={{duration: 4, repeat: Infinity, ease: 'easeInOut'}}
        />

        {/* App Logo Container */}
        <motion.div whileHover={{scale: 1.05}} className={logoContainerClass}>
          <img
            src={APP_ICON_TRANSPARENT}
            className="size-full object-contain drop-shadow-md"
            alt={t('welcome.hero.logoAlt', '{appName} Core', {appName: APP_NAME})}
          />
        </motion.div>
      </motion.div>

      {/* Orbiting Satellite Pills */}
      {satellites.map((sat, index) => {
        const Icon = sat.icon;
        const pillClass =
          `absolute flex items-center gap-1.5 px-2.5 py-1 ` +
          `rounded-full border shadow-sm backdrop-blur-md ${sat.bg}`;

        return (
          <motion.div
            style={{
              transform: `translate(${sat.x}px, ${sat.y}px)`,
              zIndex: 20,
            }}
            key={index}
            className={pillClass}
            animate={{opacity: 1, scale: 1}}
            initial={{opacity: 0, scale: 0.6}}
            transition={{delay: sat.delay, duration: 0.5, ease: [0.16, 1, 0.3, 1]}}>
            <Icon className={`size-3.5 shrink-0 ${sat.color}`} />
            <span className="text-[11px] font-semibold tracking-tight text-foreground whitespace-nowrap">
              {sat.label}
            </span>
          </motion.div>
        );
      })}
    </div>
  );
}
