import { ManifestV3Export } from '@crxjs/vite-plugin';
import packageJson from './package.json' with { type: 'json' };

export function createManifest(): ManifestV3Export {
  return {
    manifest_version: 3,
    name: '__MSG_extName__',
    version: packageJson.version,
    description: '__MSG_extDescription__',
    default_locale: 'ko',
    action: {},
    icons: {
      '16': 'images/icon/icon-16.png',
      '32': 'images/icon/icon-32.png',
      '48': 'images/icon/icon-48.png',
      '128': 'images/icon/icon-128.png',
    },
    background: {
      service_worker: 'src/background.ts',
    },
    content_scripts: [
      {
        matches: ['https://learn.hansung.ac.kr/**'],
        js: ['src/popover/index.tsx'],
      },
    ],
    web_accessible_resources: [
      {
        resources: ['assets/*', 'assets/*.css', '*.webp', '*.png', '*.jpg', '*.jpeg', '*.gif'],
        matches: ['*://*/*'],
      },
    ],
    permissions: ['storage'],
    host_permissions: ['https://learn.hansung.ac.kr/*'],
  };
}
