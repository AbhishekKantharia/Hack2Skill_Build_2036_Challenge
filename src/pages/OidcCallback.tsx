import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { userManager } from '@/lib/auth';

export const OidcCallback = () => {
  const navigate = useNavigate();
  useEffect(() => {
    userManager.signinRedirectCallback().then(() => {
      navigate('/');
    });
  }, [navigate]);
  return <div>Signing in …</div>;
};
