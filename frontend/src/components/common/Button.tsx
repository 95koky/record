import type { ButtonHTMLAttributes, ReactNode } from 'react'
import Icon, { type IconName } from './Icon'

export type ButtonVariant = 'primary' | 'seal' | 'secondary' | 'line' | 'ghost' | 'danger' | 'kakao'

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  variant?: ButtonVariant
  small?: boolean
  icon?: IconName
  /** 처리 중. 눌러도 반응하지 않고, 읽기 프로그램에는 "처리 중"으로 알려 준다 */
  loading?: boolean
  type?: 'button' | 'submit'
  children: ReactNode
}

export default function Button({
  variant = 'primary',
  small = false,
  icon,
  loading = false,
  disabled = false,
  type = 'button',
  className,
  children,
  ...rest
}: ButtonProps) {
  const classes = ['bj-btn', `bj-btn-${variant}`, small ? 'bj-btn-sm' : '', className ?? ''].filter(Boolean).join(' ')
  return (
    <button
      {...rest}
      type={type}
      className={classes}
      disabled={disabled}
      aria-busy={loading || undefined}
      onClick={loading ? undefined : rest.onClick}
    >
      {loading ? <span className="bj-spin" aria-hidden="true" /> : icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  )
}
