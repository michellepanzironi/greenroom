import type { HeadersFunction, LoaderFunctionArgs } from "@remix-run/node";
import { Link, Outlet, useLoaderData, useRouteError } from "@remix-run/react";
import { boundary } from "@shopify/shopify-app-remix/server";
import { NavMenu } from "@shopify/app-bridge-react";
import polarisStyles from "@shopify/polaris/build/esm/styles.css?url";
import * as Polaris from '@shopify/polaris';
import '@shopify/polaris/build/esm/styles.css';
import { authenticate } from "../shopify.server";


const AppProvider = Polaris.AppProvider;
const Page = Polaris.Page;
const Layout = Polaris.Layout;
const Text = Polaris.Text;

export const links = () => [{ rel: "stylesheet", href: polarisStyles }];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);

  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

export default function App() {
  const { apiKey } = useLoaderData<typeof loader>();
  console.log("AppProvider is:", AppProvider);
if ( !AppProvider ) throw new Error("AppProvider is undefined");

  return (

      <Polaris.AppProvider i18n={{}}>
        <Polaris.Page title="Test Polaris Page">
          <Polaris.Layout>
            <Polaris.Text as="h1" variant="headingLg">
              Hello Polaris
            </Polaris.Text>
          </Polaris.Layout>
        </Polaris.Page>
      </Polaris.AppProvider>

  );
  // <NavMenu>
  //       <Link to="/app" rel="home">
  //         Home
  //       </Link>
  //       <Link to="/app/additional">Additional page</Link>
  //     </NavMenu>
  //     <Outlet />
}

// Shopify needs Remix to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
