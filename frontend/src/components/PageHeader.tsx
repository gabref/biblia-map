interface PageHeaderProps {
   eyebrow: string;
   title: string;
   description?: string;
   /** A control on the title's row, beside the `h1` (the timeline's "About this view" toggle). */
   titleAction?: React.ReactNode;
   children?: React.ReactNode;
}

export function PageHeader({ eyebrow, title, description, titleAction, children }: PageHeaderProps): React.ReactElement {
   return (
      <header className="page-header">
         <div>
            <p className="eyebrow">{eyebrow}</p>
            {titleAction
               ? (
                  <div className="page-header-title">
                     <h1>{title}</h1>
                     {titleAction}
                  </div>
               )
               : <h1>{title}</h1>}
            {description ? <p className="page-description">{description}</p> : null}
         </div>
         {children ? <div className="page-header-actions">{children}</div> : null}
      </header>
   );
}
