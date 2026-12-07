// Sample data for the prototype. In the product, accounts, projects and assigned tasks come from the
// company platform and the password check happens on the server. Delete this file when that exists.
export const ASSIGNED = [
  { id: 'pr0', name: 'Tech Exactly', color: '#3B3B42', isDefault: true, tasks: [
    { id: 't01', name: 'Internal meeting' }, { id: 't03', name: 'Training and learning' } ] },
  { id: 'pr1', name: 'PMS Platform', color: '#2F5D8A', tasks: [
    { id: 't11', name: 'Weekly score report' }, { id: 't12', name: 'Task assignment screen' } ] },
  { id: 'pr2', name: 'FMS Workflows', color: '#1F8A7E', tasks: [
    { id: 't21', name: 'Step builder' } ] },
];

export const ACCOUNTS = [
  { email: 'employee@example.com', password: 'demo1234', name: 'Aarav Mehta', role: 'employee', roleLabel: 'Employee' },
  { email: 'hr@example.com', password: 'demo1234', name: 'Neha Kulkarni', role: 'hr', roleLabel: 'Human Resources' },
];
