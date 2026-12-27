import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Photo from '../components/Photo.jsx';
import { Reveal } from '../components/Motion.jsx';
import { api } from '../api.js';

export default function Documents() {
  const [services, setServices] = useState([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api('/v1/services').then((list) => setServices(list || []), () => setFailed(true));
  }, []);
  return (
    <section id="documents" className="documents" aria-labelledby="documents-title">
      <div className="wrap documents__grid">
        <Reveal className="documents__intro">
          <h2 id="documents-title" className="h2">Documents we handle</h2>
          <p className="lead">Choose the document you need. We show what is required, what the council already holds, and what is left for you to do.</p>
          <Photo className="documents__photo" file="hall.jpg" alt="A council hall in Cameroon" caption="Photo: council hall, Cameroon" />
        </Reveal>
        <ol className="index">
          {failed && <li className="lead" role="status">The list of services could not be loaded. Please try again later.</li>}
          {services.map((d, i) => (
            <Reveal as="li" key={d.code} delay={i * 50}>
              <Link to={`/signup?service=${d.code}`} className="entry">
                <span className="entry__title">
                  <b>{d.name}</b>
                  <em>{d.description}</em>
                </span>
              </Link>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
