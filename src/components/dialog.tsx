import type { ReactNode } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog as AstryxDialog, DialogHeader } from '@astryxdesign/core/Dialog'

export interface Confirmation {
  title: string
  message: string
  accept: string
  cancel?: string
  danger?: boolean
}

export function Dialog({ title, children, close, actions }: {
  title: string; children: ReactNode; close: () => void; actions?: ReactNode
}) {
  return <AstryxDialog isOpen aria-label={title} onOpenChange={open => { if (!open) close() }}
    purpose="form" width="min(540px, calc(100vw - 24px))" maxHeight="calc(100dvh - 24px)" className="nova-dialog">
    <div className="nova-dialog-frame">
      <DialogHeader title={title} onOpenChange={close}/>
      <div className="nova-dialog-body">{children}</div>
      {actions && <div className="nova-dialog-actions">{actions}</div>}
    </div>
  </AstryxDialog>
}

export function ConfirmDialog({ question, resolve }: { question: Confirmation; resolve: (answer: boolean) => void }) {
  return <Dialog title={question.title} close={() => resolve(false)}>
    <p className="hint">{question.message}</p>
    <div className="dialog-actions">
      <Button label={question.cancel ?? 'Cancelar'} variant="secondary" onClick={() => resolve(false)}/>
      <Button label={question.accept} variant={question.danger ? 'destructive' : 'primary'} onClick={() => resolve(true)}/>
    </div>
  </Dialog>
}
