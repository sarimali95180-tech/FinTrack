import React from 'react';

const Button = ({ 
  children, 
  variant = 'primary', 
  type = 'button', 
  fullWidth = false, 
  loading = false, 
  className = '',
  ...props 
}) => {
  const variantClasses = {
    primary: 'btn-primary',
    secondary: 'btn-outline',
    accent: 'btn-accent',
    danger: 'btn-danger',
    ghost: 'btn-ghost',
    outline: 'btn-outline',
  };

  const btnClass = `btn ${variantClasses[variant] || 'btn-primary'} ${className}`;

  return (
    <button 
      type={type} 
      className={btnClass}
      disabled={loading || props.disabled}
      style={{
        width: fullWidth ? '100%' : undefined,
        ...props.style
      }}
      {...props}
    >
      {loading ? 'Processing...' : children}
    </button>
  );
};

export default Button;
