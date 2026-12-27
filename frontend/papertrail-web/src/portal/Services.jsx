import { Link } from 'react-router-dom';
import { PageHead } from './Parts.jsx';
import { SERVICE_FORMS } from './serviceForms.js';

export default function Services({ services }) {
  return (
    <>
      <PageHead kicker="Service catalogue" title="What do you need?" />
      <ol className="index catalogue">
        {services.map((service) => (
          <li key={service.code}>
            <Link className="entry" to={`/app/services/${service.code}`}>
              <span className="entry__title"><i>{SERVICE_FORMS[service.code]?.number}</i><b>{service.name}</b><em>{service.description}</em></span>
              <span className="entry__leader" aria-hidden="true" />
              <span className="entry__tag is-green">{service.requiredDocuments.length} documents needed</span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}
