import { Link } from 'react-router-dom';
import { PageHead } from './Parts.jsx';

export default function Services({ services }) {
  return (
    <>
      <PageHead title="What do you need?" lead="Have these documents ready, or save a draft and add them later." />
      <ol className="index catalogue">
        {services.map((service) => (
          <li key={service.code}>
            <Link className="entry" to={`/app/services/${service.code}`}>
              <span className="entry__title"><b>{service.name}</b><em>{service.description}</em><small>{service.requiredDocuments.map((document) => document.label).join(' · ')}</small></span>
              <span className="entry__leader" aria-hidden="true" />
              <span className="entry__tag is-green">{service.requiredDocuments.length} documents needed</span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}
