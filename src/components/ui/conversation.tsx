import * as React from 'react'
import { useDirection } from '@base-ui/react/direction-provider'
import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cva, type VariantProps } from 'class-variance-authority'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'

import { cn } from '@/lib/utils'

const EASE = [0.22, 1, 0.36, 1] as const
const RESIZE = { duration: 0.28, ease: EASE }
const ENTER = {
  initial: { opacity: 0, y: 4, filter: 'blur(2px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  transition: {
    duration: 0.28,
    ease: EASE,
  },
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function subscribeToMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches
const noMotionPreference = () => false

const useReducedMotion = () =>
  React.useSyncExternalStore(subscribeToMotion, prefersReducedMotion, noMotionPreference)

function Conversation({ className, children, ref, ...props }: React.ComponentProps<'div'>) {
  const frame = React.useRef<HTMLDivElement>(null)
  const messageCount = React.Children.toArray(children).length

  React.useLayoutEffect(() => {
    const element = frame.current
    if (!element) return

    element.style.removeProperty('--conversation-height')
    element.style.setProperty('--conversation-height', getComputedStyle(element).height)
  }, [messageCount])

  const element = useRender({
    defaultTagName: 'div',
    ref: ref ? [frame, ref] : frame,
    props: {
      ...props,
      'data-slot': 'conversation',
      className: cn('flex h-(--conversation-height) min-w-0 flex-col justify-end gap-2', className),
      children,
    },
  })
  return <LayoutGroup>{element}</LayoutGroup>
}

const bubbleVariants = cva(
  'group/bubble relative flex w-fit max-w-[80%] min-w-0 shrink-0 flex-col gap-1 has-data-morph:w-full group-data-[align=end]/message:self-end data-[align=end]:self-end data-[variant=ghost]:max-w-full',
  {
    variants: {
      variant: {
        default:
          '*:data-[slot=conversation-content]:bg-bubble-sent *:data-[slot=conversation-content]:text-bubble-sent-foreground [&>[data-slot=conversation-content]:is(button,a):hover]:bg-bubble-sent/80',
        secondary:
          '*:data-[slot=conversation-content]:bg-secondary *:data-[slot=conversation-content]:text-secondary-foreground [&>[data-slot=conversation-content]:is(button,a):hover]:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]',
        muted:
          '*:data-[slot=conversation-content]:bg-bubble-received *:data-[slot=conversation-content]:text-bubble-received-foreground [&>[data-slot=conversation-content]:is(button,a):hover]:bg-[color-mix(in_oklch,var(--bubble-received),var(--foreground)_5%)]',
        tinted:
          '*:data-[slot=conversation-content]:bg-[oklch(from_var(--primary)_0.93_calc(c*0.4)_h)] *:data-[slot=conversation-content]:text-foreground dark:*:data-[slot=conversation-content]:bg-[oklch(from_var(--primary)_0.3_calc(c*0.4)_h)] [&>[data-slot=conversation-content]:is(button,a):hover]:bg-[oklch(from_var(--primary)_0.88_calc(c*0.5)_h)] dark:[&>[data-slot=conversation-content]:is(button,a):hover]:bg-[oklch(from_var(--primary)_0.35_calc(c*0.5)_h)]',
        outline:
          '*:data-[slot=conversation-content]:border-border *:data-[slot=conversation-content]:bg-background [&>[data-slot=conversation-content]:is(button,a):hover]:bg-muted [&>[data-slot=conversation-content]:is(button,a):hover]:text-foreground dark:[&>[data-slot=conversation-content]:is(button,a):hover]:bg-input/30',
        ghost:
          'border-none *:data-[slot=conversation-content]:rounded-none *:data-[slot=conversation-content]:bg-transparent *:data-[slot=conversation-content]:p-0 [&>[data-slot=conversation-content]:is(button,a):hover]:bg-muted [&>[data-slot=conversation-content]:is(button,a):hover]:text-foreground dark:[&>[data-slot=conversation-content]:is(button,a):hover]:bg-muted/50',
        destructive:
          '*:data-[slot=conversation-content]:bg-destructive/10 *:data-[slot=conversation-content]:text-destructive dark:*:data-[slot=conversation-content]:bg-destructive/20 [&>[data-slot=conversation-content]:is(button,a):hover]:bg-destructive/20 dark:[&>[data-slot=conversation-content]:is(button,a):hover]:bg-destructive/30',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

function ConversationPosition({ ref, ...props }: React.ComponentProps<'div'>) {
  const still = useReducedMotion()
  return useRender({
    defaultTagName: 'div',
    render: (
      <motion.div
        layout="position"
        initial={false}
        transition={{ layout: still ? { duration: 0 } : RESIZE }}
      />
    ),
    props,
    ref,
  })
}

function ConversationBubble({
  variant = 'default',
  align = 'start',
  sentAt,
  className,
  children,
  onClick,
  ...props
}: React.ComponentProps<'div'> &
  VariantProps<typeof bubbleVariants> & {
    align?: 'start' | 'end'
    sentAt?: React.ReactNode
  }) {
  const [revealed, setRevealed] = React.useState(false)

  return (
    <ConversationPosition
      data-slot="conversation-bubble"
      data-variant={variant}
      data-align={align}
      data-revealed={sentAt && revealed ? '' : undefined}
      className={cn(bubbleVariants({ variant }), sentAt ? 'cursor-pointer' : undefined, className)}
      onClick={(event) => {
        onClick?.(event)
        if (!sentAt) return

        if ((event.target as Element).closest('a,button,[role="button"]')) return
        setRevealed((open) => !open)
      }}
      {...props}
    >
      {children}
      {sentAt ? (

        <div
          data-slot="conversation-time"
          className="-mt-1 grid grid-rows-[0fr] transition-[grid-template-rows] duration-200 ease-out group-data-revealed/bubble:grid-rows-[1fr] motion-reduce:transition-none"
        >
          <div className="min-h-0 overflow-hidden">
            <time className="block px-3.5 pt-1 text-xs font-medium text-muted-foreground group-data-[align=end]/bubble:text-end">
              {sentAt}
            </time>
          </div>
        </div>
      ) : null}
    </ConversationPosition>
  )
}

function ConversationContent({
  animated = false,
  className,
  render,
  ref,
  ...props
}: useRender.ComponentProps<'div'> & { animated?: boolean }) {
  const still = useReducedMotion()
  return useRender({
    defaultTagName: 'div',
    props: mergeProps<'div'>(
      {
        className: cn(
          'relative w-fit max-w-full min-w-0 rounded-[18px] border border-transparent px-3.5 py-2 text-sm leading-snug wrap-break-word group-data-[align=end]/bubble:self-end [button]:text-start [button,a]:transition-ring [button,a]:outline-none [button,a]:focus-visible:border-ring [button,a]:focus-visible:ring-3 [button,a]:focus-visible:ring-ring/50',

          '[unicode-bidi:plaintext]',

          'group-data-[align=end]/bubble:rounded-ee-[8px] group-data-[align=start]/bubble:rounded-es-[8px]',

          '[[data-slot=conversation-bubble][data-align=start]+[data-slot=conversation-bubble][data-align=start]>&]:rounded-ss-[8px]',
          '[[data-slot=conversation-bubble][data-align=end]+[data-slot=conversation-bubble][data-align=end]>&]:rounded-se-[8px]',
          className,
        ),
      },
      props,
    ),

    render:
      render ??
      (animated ? (
        <motion.div
          initial={still ? false : ENTER.initial}
          animate={ENTER.animate}
          transition={ENTER.transition}
        />
      ) : undefined),
    ref,
    state: {
      slot: 'conversation-content',
    },
  })
}

function Words({ text }: { text: string }) {
  const still = useReducedMotion()
  const direction = useDirection()
  const offset = still ? 0 : direction === 'rtl' ? 3 : -3
  const words = text.split(' ')
  return words.map((word, index) => (
    <motion.span

      key={index}
      className="inline-block whitespace-pre"
      variants={{
        hidden: { opacity: 0, transform: `translateX(${String(offset)}px)`, filter: 'blur(1px)' },
        visible: {
          opacity: 1,
          transform: 'translateX(0px)',
          filter: 'blur(0px)',
          transition: { duration: still ? 0 : 0.22, ease: EASE },
        },
      }}
    >
      {word}
      {index < words.length - 1 ? ' ' : ''}
    </motion.span>
  ))
}

function ConversationThinking({
  label = 'Thinking',
  className,
  ...props
}: Omit<React.ComponentProps<'span'>, 'children'> & { label?: string }) {
  return (
    <span
      data-slot="conversation-thinking"
      role="status"
      className={cn('t-msg-dots', className)}
      {...props}
    >
      <span className="sr-only">{label}</span>
      <span aria-hidden className="t-msg-dot [--msg-dot-index:0]" />
      <span aria-hidden className="t-msg-dot [--msg-dot-index:1]" />
      <span aria-hidden className="t-msg-dot [--msg-dot-index:2]" />
    </span>
  )
}

function ConversationMorph({
  measure,
  children,
  className,
  style,
  ...props
}: React.ComponentProps<'div'> & { measure: React.ReactNode }) {
  const still = useReducedMotion()
  const sizer = React.useRef<HTMLDivElement>(null)
  const [size, setSize] = React.useState<{ width: number; height: number; contentWidth: number }>()

  React.useLayoutEffect(() => {
    const element = sizer.current
    if (!element) return
    const update = () => {
      const style = getComputedStyle(element)
      const width = parseFloat(style.width)
      const height = parseFloat(style.height)
      const contentWidth =
        width -
        parseFloat(style.paddingInlineStart) -
        parseFloat(style.paddingInlineEnd) -
        parseFloat(style.borderInlineStartWidth) -
        parseFloat(style.borderInlineEndWidth)
      setSize((current) =>
        current?.width === width &&
        current.height === height &&
        current.contentWidth === contentWidth
          ? current
          : { width, height, contentWidth },
      )
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [measure])

  return (
    <>

      <ConversationContent
        ref={sizer}
        aria-hidden
        style={style}
        className={cn(className, 'pointer-events-none invisible absolute start-0 top-0')}
      >
        {measure}
      </ConversationContent>
      <ConversationContent
        animated
        data-morph=""
        className={cn('overflow-hidden', className)}
        style={
          {
            ...style,
            '--conversation-content-width': size ? `${String(size.contentWidth)}px` : undefined,
          } as React.CSSProperties
        }
        render={
          <motion.div
            initial={still ? false : ENTER.initial}
            animate={{ ...ENTER.animate, width: size?.width, height: size?.height }}
            transition={{
              ...ENTER.transition,
              width: still ? { duration: 0 } : RESIZE,
              height: still ? { duration: 0 } : RESIZE,
            }}
          />
        }
        {...props}
      >
        {children}
      </ConversationContent>
    </>
  )
}

function ConversationReply({
  thinking = false,
  children = '',
  onRevealed,
  className,
  ...props
}: Omit<React.ComponentProps<'div'>, 'children'> & {
  thinking?: boolean
  children?: string
  onRevealed?: () => void
}) {
  const still = useReducedMotion()
  const words = children.split(' ')

  return (
    <ConversationMorph
      className={className}
      measure={
        <p dir="auto" className={thinking ? 'flex items-center' : undefined}>
          {thinking ? (
            <ConversationThinking />
          ) : (
            words.map((word, index) => (
              <span key={index} className="inline-block whitespace-pre">
                {word}
                {index < words.length - 1 ? ' ' : ''}
              </span>
            ))
          )}
        </p>
      }
      {...props}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {thinking ? (
          <motion.div
            key="thinking"
            className="flex items-center"
            initial={still ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6, filter: 'blur(2px)' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <ConversationThinking />
          </motion.div>
        ) : (
          <motion.p
            key="reveal"
            dir="auto"
            className="w-(--conversation-content-width) leading-snug"
            initial={still ? false : 'hidden'}
            animate="visible"
            onAnimationComplete={(definition) => {
              if (definition === 'visible') onRevealed?.()
            }}
            variants={{
              hidden: {},
              visible: {
                transition: {
                  staggerChildren: still ? 0 : 0.045,
                  delayChildren: still ? 0 : 0.03,
                },
              },
            }}
          >
            <Words text={children} />
          </motion.p>
        )}
      </AnimatePresence>
    </ConversationMorph>
  )
}

function ConversationTool({
  icon,
  pending = false,
  children,
  onRevealed,
  className,
  ...props
}: Omit<React.ComponentProps<'div'>, 'children'> & {
  icon: React.ReactNode
  pending?: boolean
  children?: string
  onRevealed?: () => void
}) {
  const still = useReducedMotion()
  const labelClass = cn(
    'flex shrink-0 items-center pe-2.5 whitespace-nowrap',
    !pending && '-ms-1.5',
  )

  return (
    <ConversationMorph
      className={cn('flex items-center gap-1.5 overflow-hidden rounded-[22px] p-1', className)}
      measure={
        <>
          <span className="size-9 shrink-0" />
          {children ? <span className={labelClass}>{children}</span> : null}
        </>
      }
      {...props}
    >
      <span className="relative flex size-9 shrink-0 items-center justify-center">
        <AnimatePresence initial={false}>
          {pending && (
            <motion.svg
              key="loader"
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24 }}
              className="absolute inset-0 size-9 animate-spin [animation-duration:0.7s]"
              viewBox="0 0 28 28"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="14"
                cy="14"
                r="11"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              >
                <animate
                  attributeName="stroke-dasharray"
                  dur="0.7s"
                  repeatCount="indefinite"
                  calcMode="spline"
                  keyTimes="0;0.5;1"
                  keySplines="0.37 0 0.63 1;0.37 0 0.63 1"
                  values="2 110;14 110;2 110"
                />
                <animate
                  attributeName="stroke-dashoffset"
                  dur="0.7s"
                  repeatCount="indefinite"
                  calcMode="spline"
                  keyTimes="0;0.5;1"
                  keySplines="0.37 0 0.63 1;0.37 0 0.63 1"
                  values="0;-6;0"
                />
              </circle>
            </motion.svg>
          )}
        </AnimatePresence>
        {icon}
      </span>
      <AnimatePresence mode="popLayout" initial={false}>
        {children ? (

          <motion.span
            key={children}
            initial={still ? false : 'hidden'}
            animate="visible"
            exit={{ opacity: 0, filter: 'blur(4px)' }}
            transition={{ duration: 0.24 }}
            onAnimationComplete={(definition) => {
              if (definition === 'visible') onRevealed?.()
            }}
            variants={{
              hidden: {},
              visible: {
                transition: { staggerChildren: still ? 0 : 0.045, delayChildren: still ? 0 : 0.03 },
              },
            }}

            className={labelClass}
          >
            <span dir="auto">
              <Words text={children} />
            </span>
          </motion.span>
        ) : null}
      </AnimatePresence>
    </ConversationMorph>
  )
}

const bubbleReactionsVariants = cva(
  'absolute z-10 flex w-fit shrink-0 items-center justify-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-sm ring-3 ring-card has-[button]:p-0',
  {
    variants: {
      side: {
        top: 'top-0 -translate-y-3/4',
        bottom: 'bottom-0 translate-y-3/4',
      },
      align: {
        start: 'start-3',
        end: 'end-3',
      },
    },
    defaultVariants: {
      side: 'bottom',
      align: 'end',
    },
  },
)

function ConversationReactions({
  side = 'bottom',
  align = 'end',
  className,
  ...props
}: React.ComponentProps<'div'> & {
  align?: 'start' | 'end'
  side?: 'top' | 'bottom'
}) {
  return (
    <div
      data-slot="conversation-reactions"
      data-align={align}
      data-side={side}
      className={cn(bubbleReactionsVariants({ side, align }), className)}
      {...props}
    />
  )
}

export {
  Conversation,
  ConversationBubble,
  ConversationContent,
  ConversationReactions,
  ConversationReply,
  ConversationThinking,
  ConversationTool,
}
