export const AppointmentCommands = {
  CREATE_APPOINTMENT: { cmd: 'createAppointment' },
  FIND_ALL_APPOINTMENTS: { cmd: 'findAllAppointments' },
  COUNT_PENDING_APPOINTMENTS: { cmd: 'countPendingAppointments' },
  FIND_USER_APPOINTMENTS: { cmd: 'findUserAppointments' },
  FIND_ONE_APPOINTMENT: { cmd: 'findOneAppointment' },
  UPDATE_APPOINTMENT: { cmd: 'updateAppointment' },
  APPROVE_APPOINTMENT: { cmd: 'approveAppointment' },
  DENY_APPOINTMENT: { cmd: 'denyAppointment' },
  CANCEL_APPOINTMENT: { cmd: 'cancelAppointment' },
  COMPLETE_APPOINTMENT: { cmd: 'completeAppointment' },
  GENERATE_INVOICE: { cmd: 'generateInvoice' },
  FIND_USER_INVOICES: { cmd: 'findUserInvoices' },
  PAY_INVOICE: { cmd: 'payInvoice' },
};

export const AvailabilityCommands = {
  CREATE_AVAILABILITY: { cmd: 'createAvailability' },
  FIND_ALL_AVAILABILITIES: { cmd: 'findAllAvailabilities' },
  FIND_OWNER_AVAILABILITIES: { cmd: 'findOwnerAvailabilities' },
  FIND_ONE_AVAILABILITY: { cmd: 'findOneAvailability' },
  UPDATE_AVAILABILITY: { cmd: 'updateAvailability' },
  REMOVE_AVAILABILITY: { cmd: 'removeAvailability' },
  CREATE_AVAILABILITY_OVERRIDE: { cmd: 'createAvailabilityOverride' },
  FIND_ALL_AVAILABILITY_OVERRIDES: { cmd: 'findAllAvailabilityOverrides' },
  FIND_OWNER_AVAILABILITY_OVERRIDES: { cmd: 'findOwnerAvailabilityOverrides' },
  FIND_ONE_AVAILABILITY_OVERRIDE: { cmd: 'findOneAvailabilityOverride' },
  UPDATE_AVAILABILITY_OVERRIDE: { cmd: 'updateAvailabilityOverride' },
  REMOVE_AVAILABILITY_OVERRIDE: { cmd: 'removeAvailabilityOverride' },
};

export const ResourceCommands = {
  CREATE_RESOURCE: { cmd: 'createResource' },
  FIND_ALL_RESOURCES: { cmd: 'findAllResources' },
  FIND_RESOURCES_BY_TYPE: { cmd: 'findResourcesByType' },
  FIND_ONE_RESOURCE: { cmd: 'findOneResource' },
  UPDATE_RESOURCE: { cmd: 'updateResource' },
  REMOVE_RESOURCE: { cmd: 'removeResource' },
  CHECK_RESOURCE_AVAILABILITY: { cmd: 'checkResourceAvailability' },
};
