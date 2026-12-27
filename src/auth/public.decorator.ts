import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/** Opens a route to everyone. All other routes need a signed request. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
